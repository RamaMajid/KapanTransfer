import crypto from "node:crypto";
import { timingSafeEqualHex } from "../crypto";

export interface SendWhatsAppUtilityParams {
  toE164: string;
  bodyText: string;
  phoneNumberId?: string;
  accessToken?: string;
}

export interface SendWhatsAppResult {
  providerMessageId: string;
  mode: "live" | "simulated";
}

/**
 * Verify Meta WhatsApp Cloud API webhook signature (`X-Hub-Signature-256: sha256=<hex>`).
 */
export function verifyMetaWebhookSignature(
  rawBody: string,
  signatureHeader: string | null,
  appSecret: string,
): boolean {
  if (!signatureHeader || !appSecret || !signatureHeader.startsWith("sha256=")) {
    return false;
  }
  const provided = signatureHeader.slice("sha256=".length).trim().toLowerCase();
  const expected = crypto
    .createHmac("sha256", appSecret)
    .update(rawBody, "utf8")
    .digest("hex")
    .toLowerCase();

  return timingSafeEqualHex(provided, expected);
}

/**
 * Dispatch an Official Meta WhatsApp Cloud API message (PRO / BUSINESS tiers only).
 * Falls back to deterministic test simulation when credentials are omitted in test/dev.
 */
export async function sendWhatsAppUtilityMessage(
  params: SendWhatsAppUtilityParams,
): Promise<SendWhatsAppResult> {
  const phoneNumberId = params.phoneNumberId || process.env.META_WA_PHONE_NUMBER_ID;
  const accessToken = params.accessToken || process.env.META_WA_ACCESS_TOKEN;
  const apiVersion = process.env.META_WA_API_VERSION || "v21.0";

  if (!phoneNumberId || !accessToken) {
    if (process.env.NODE_ENV === "production") {
      throw new Error("META_WA_PHONE_NUMBER_ID and META_WA_ACCESS_TOKEN are required in production");
    }
    return {
      providerMessageId: `wamid.sim.${crypto.randomUUID()}`,
      mode: "simulated",
    };
  }

  const endpoint = `https://graph.facebook.com/${apiVersion}/${phoneNumberId}/messages`;
  const response = await fetch(endpoint, {
    method: "POST",
    headers: {
      authorization: `Bearer ${accessToken}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({
      messaging_product: "whatsapp",
      recipient_type: "individual",
      to: params.toE164.replace(/\D/g, ""),
      type: "text",
      text: {
        preview_url: true,
        body: params.bodyText,
      },
    }),
  });

  if (!response.ok) {
    throw new Error(`Meta WhatsApp Cloud API failed with HTTP ${response.status}`);
  }

  const json = (await response.json()) as { messages?: Array<{ id?: string }> };
  const messageId = json.messages?.[0]?.id;
  if (!messageId) {
    throw new Error("Meta WhatsApp Cloud API response missing message id");
  }

  return {
    providerMessageId: messageId,
    mode: "live",
  };
}

export interface MetaStatusUpdate {
  providerMessageId: string;
  status: "SENT" | "DELIVERED" | "READ" | "FAILED";
  errorSummary?: string;
}

export function extractMetaStatusUpdates(payload: unknown): MetaStatusUpdate[] {
  if (!payload || typeof payload !== "object") {
    return [];
  }
  const updates: MetaStatusUpdate[] = [];
  const root = payload as {
    entry?: Array<{
      changes?: Array<{
        value?: {
          statuses?: Array<{
            id?: string;
            status?: string;
            errors?: Array<{ title?: string; message?: string }>;
          }>;
        };
      }>;
    }>;
  };

  for (const entry of root.entry ?? []) {
    for (const change of entry.changes ?? []) {
      for (const st of change.value?.statuses ?? []) {
        if (!st.id || !st.status) continue;
        const upper = st.status.toUpperCase();
        if (upper === "SENT" || upper === "DELIVERED" || upper === "READ" || upper === "FAILED") {
          const err = st.errors?.[0];
          updates.push({
            providerMessageId: st.id,
            status: upper,
            errorSummary: err ? `${err.title ?? "Meta error"}: ${err.message ?? ""}`.trim() : undefined,
          });
        }
      }
    }
  }
  return updates;
}

