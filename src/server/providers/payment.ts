import crypto from "node:crypto";
import { timingSafeEqualHex } from "../crypto";
import { AppError } from "../errors";

export type SupportedPaymentProvider = "mayar" | "midtrans" | "xendit";

export interface NormalizedPaymentWebhookEvent {
  provider: SupportedPaymentProvider;
  externalEventId: string;
  eventType: "PAYMENT_PAID" | "PAYMENT_FAILED" | "PAYMENT_REFUNDED" | "IGNORED";
  targetType: "SUBSCRIPTION" | "INVOICE";
  referenceId: string;
  amountIdr: number;
  paymentChannel: "BYO_QRIS" | "BYO_VA" | "BYO_LINK";
}

function parseJsonRecord(rawBody: string): Record<string, unknown> {
  const parsed: unknown = JSON.parse(rawBody);
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new AppError({
      status: 400,
      code: "BAD_REQUEST",
      message: "Payload webhook harus berupa objek JSON.",
    });
  }
  return parsed as Record<string, unknown>;
}

/**
 * Verify provider webhook signature using timing-safe comparison.
 * - mayar: HMAC-SHA256 hex in `x-mayar-signature` or callback token in `x-callback-token`
 * - xendit: `x-callback-token` exact match
 * - midtrans: SHA-512(`order_id + status_code + gross_amount + serverKey`) compared to `signature_key`
 */
export function verifyPaymentWebhookSignature(params: {
  provider: SupportedPaymentProvider;
  rawBody: string;
  headers: Headers;
  secret: string;
}): boolean {
  if (!params.secret) {
    return false;
  }

  if (params.provider === "xendit") {
    const token = params.headers.get("x-callback-token")?.trim() ?? "";
    return token.length > 0 && timingSafeEqualHex(token, params.secret);
  }

  if (params.provider === "mayar") {
    const sig = params.headers.get("x-mayar-signature")?.trim();
    if (sig) {
      const expected = crypto
        .createHmac("sha256", params.secret)
        .update(params.rawBody, "utf8")
        .digest("hex");
      return timingSafeEqualHex(sig.toLowerCase(), expected.toLowerCase());
    }
    const token = params.headers.get("x-callback-token")?.trim() ?? "";
    return token.length > 0 && timingSafeEqualHex(token, params.secret);
  }

  // midtrans: SHA-512(order_id + status_code + gross_amount + server_key)
  const body = parseJsonRecord(params.rawBody);
  const orderId = String(body.order_id ?? "");
  const statusCode = String(body.status_code ?? "");
  const grossAmount = String(body.gross_amount ?? "");
  const signatureKey = String(body.signature_key ?? "");
  if (!orderId || !statusCode || !grossAmount || !signatureKey) {
    return false;
  }
  const expected = crypto
    .createHash("sha512")
    .update(`${orderId}${statusCode}${grossAmount}${params.secret}`, "utf8")
    .digest("hex");
  return timingSafeEqualHex(signatureKey.toLowerCase(), expected.toLowerCase());
}

/**
 * Parse provider-specific payload into a normalized KapanTransfer payment event.
 * Reference prefix convention:
 * - `sub_<providerRef>` -> Subscription / Founding Member transaction
 * - `inv_<invoiceId>`   -> Client BYO-Gateway invoice payment
 */
export function parsePaymentWebhookEvent(
  provider: SupportedPaymentProvider,
  rawBody: string,
): NormalizedPaymentWebhookEvent {
  const body = parseJsonRecord(rawBody);
  const data =
    body.data && typeof body.data === "object" && !Array.isArray(body.data)
      ? (body.data as Record<string, unknown>)
      : body;

  const externalEventId = String(
    body.event_id ??
      body.id ??
      data.transaction_id ??
      data.id ??
      body.order_id ??
      "",
  ).trim();

  const referenceId = String(
    data.reference_id ??
      data.external_id ??
      body.external_id ??
      body.order_id ??
      "",
  ).trim();

  if (!externalEventId || !referenceId) {
    throw new AppError({
      status: 422,
      code: "VALIDATION_ERROR",
      message: "Event webhook tidak memiliki event_id atau reference_id.",
    });
  }

  const rawStatus = String(
    data.status ?? body.transaction_status ?? body.event ?? "",
  ).toUpperCase();

  let eventType: NormalizedPaymentWebhookEvent["eventType"] = "IGNORED";
  if (["PAID", "SETTLEMENT", "CAPTURE", "SUCCESS", "PAYMENT.RECEIVED"].includes(rawStatus)) {
    eventType = "PAYMENT_PAID";
  } else if (["FAILED", "EXPIRED", "CANCEL", "DENY"].includes(rawStatus)) {
    eventType = "PAYMENT_FAILED";
  } else if (["REFUND", "REFUNDED"].includes(rawStatus)) {
    eventType = "PAYMENT_REFUNDED";
  }

  const rawAmount = Number(data.amount ?? body.gross_amount ?? 0);
  const amountIdr = Number.isFinite(rawAmount) ? Math.max(0, Math.round(rawAmount)) : 0;

  const rawChannel = String(data.payment_method ?? body.payment_type ?? "").toUpperCase();
  const paymentChannel: NormalizedPaymentWebhookEvent["paymentChannel"] = rawChannel.includes("QRIS")
    ? "BYO_QRIS"
    : rawChannel.includes("VA") || rawChannel.includes("BANK_TRANSFER")
      ? "BYO_VA"
      : "BYO_LINK";

  const targetType: NormalizedPaymentWebhookEvent["targetType"] = referenceId.startsWith("sub_")
    ? "SUBSCRIPTION"
    : "INVOICE";

  return {
    provider,
    externalEventId,
    eventType,
    targetType,
    referenceId,
    amountIdr,
    paymentChannel,
  };
}

export function isSupportedPaymentProvider(value: string): value is SupportedPaymentProvider {
  return value === "mayar" || value === "midtrans" || value === "xendit";
}

export function buildCheckoutSessionUrl(params: {
  provider: SupportedPaymentProvider;
  providerRef: string;
  amountIdr: number;
}): string {
  // shortcut: local/dev deterministic checkout placeholder URL until live Mayar/Midtrans/Xendit API key is provisioned in Phase 0B
  const baseUrl = (process.env.APP_URL ?? "http://localhost:3000").replace(/\/+$/, "");
  return `${baseUrl}/billing?checkout_ref=${encodeURIComponent(params.providerRef)}&provider=${params.provider}&amount=${params.amountIdr}`;
}

