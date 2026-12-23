import crypto from "node:crypto";
import { Prisma } from "@prisma/client";
import type { z } from "zod";
import type { WorkspaceAuthContext } from "@/server/auth-guard";
import { decryptSecret, sha256Hex } from "@/server/crypto";
import { db } from "@/server/db";
import { getServerEnv } from "@/server/env";
import { AppError } from "@/server/errors";
import {
  buildCheckoutSessionUrl,
  isSupportedPaymentProvider,
  parsePaymentWebhookEvent,
  verifyPaymentWebhookSignature,
  type SupportedPaymentProvider,
} from "@/server/providers/payment";
import {
  extractMetaStatusUpdates,
  verifyMetaWebhookSignature,
} from "@/server/providers/whatsapp";
import { FOUNDING_MEMBER_OFFER, PLAN_ENTITLEMENTS } from "@/shared/plans";
import type { billingCheckoutSchema } from "@/shared/schemas/domain";
import { currentPeriodYmWib } from "./invoices";

export async function getBillingSummary(ctx: WorkspaceAuthContext) {
  const periodYm = currentPeriodYmWib();
  const [sub, usage, foundingCount] = await Promise.all([
    db.workspaceSubscription.findUnique({ where: { workspaceId: ctx.workspaceId } }),
    db.workspaceMonthlyUsage.findUnique({
      where: { workspaceId_periodYm: { workspaceId: ctx.workspaceId, periodYm } },
    }),
    db.workspaceSubscription.count({ where: { isFoundingMember: true } }),
  ]);

  return {
    planCode: ctx.planCode,
    entitlements: ctx.entitlements,
    subscription: sub
      ? {
          status: sub.status,
          isFoundingMember: sub.isFoundingMember,
          currentPeriodStart: sub.currentPeriodStart?.toISOString() ?? null,
          currentPeriodEnd: sub.currentPeriodEnd?.toISOString() ?? null,
        }
      : null,
    usage: {
      periodYm,
      activeInvoicesCount: usage?.activeInvoicesCount ?? 0,
      waMessagesSent: usage?.waMessagesSent ?? 0,
      emailMessagesSent: usage?.emailMessagesSent ?? 0,
    },
    foundingMemberSlotsRemaining: Math.max(0, FOUNDING_MEMBER_OFFER.maxSlots - foundingCount),
  };
}

export async function createBillingCheckout(
  ctx: WorkspaceAuthContext,
  input: z.infer<typeof billingCheckoutSchema>,
) {
  if (ctx.role !== "OWNER") {
    throw new AppError({
      status: 403,
      code: "FORBIDDEN",
      message: "Hanya Owner yang dapat mengelola langganan workspace.",
    });
  }

  let planCode = input.planCode;
  let amountIdr = PLAN_ENTITLEMENTS[planCode].monthlyPriceIdr;

  if (input.isFoundingMember) {
    const claimed = await db.workspaceSubscription.count({
      where: { isFoundingMember: true },
    });
    if (claimed >= FOUNDING_MEMBER_OFFER.maxSlots) {
      throw new AppError({
        status: 409,
        code: "CONFLICT",
        message: "Kuota 10 Founding Member gelombang pertama telah penuh.",
      });
    }
    planCode = FOUNDING_MEMBER_OFFER.planCode;
    amountIdr = FOUNDING_MEMBER_OFFER.priceIdr;
  }

  const rawProvider = process.env.SUBSCRIPTION_PAYMENT_PROVIDER ?? "mayar";
  const provider: SupportedPaymentProvider = isSupportedPaymentProvider(rawProvider)
    ? rawProvider
    : "mayar";
  const providerRef = `sub_${crypto.randomUUID().replace(/-/g, "").slice(0, 20)}`;

  const txRow = await db.billingTransaction.create({
    data: {
      workspaceId: ctx.workspaceId,
      planCode,
      amountIdr: BigInt(amountIdr),
      provider,
      providerRef,
      status: "PENDING",
    },
  });

  return {
    transactionId: txRow.id,
    providerRef,
    planCode,
    amountIdr,
    isFoundingMember: input.isFoundingMember,
    checkoutUrl: buildCheckoutSessionUrl({ provider, providerRef, amountIdr }),
  };
}

/**
 * Process signed payment webhooks idempotently for BOTH:
 * 1) KapanTransfer subscriptions (`sub_*`), verified with platform `PAYMENT_WEBHOOK_SECRET`
 * 2) Client BYO-Gateway invoice payments (`inv_*`), verified with encrypted workspace secret (or platform fallback)
 */
export async function processPaymentWebhook(params: {
  providerRaw: string;
  rawBody: string;
  headers: Headers;
}): Promise<{ received: true; duplicate: boolean; action: string }> {
  if (!isSupportedPaymentProvider(params.providerRaw)) {
    throw new AppError({
      status: 404,
      code: "NOT_FOUND",
      message: "Provider pembayaran tidak dikenal.",
    });
  }
  const provider = params.providerRaw;
  const event = parsePaymentWebhookEvent(provider, params.rawBody);

  // Resolve exact verification secret based on target type
  let secret = process.env.PAYMENT_WEBHOOK_SECRET ?? "";
  let targetInvoiceId: string | null = null;

  if (event.targetType === "INVOICE") {
    const invKey = event.referenceId.startsWith("inv_")
      ? event.referenceId.slice(4)
      : event.referenceId;

    const inv = await db.invoice.findFirst({
      where: {
        OR: [{ id: invKey }, { byoExternalRef: event.referenceId }],
        deletedAt: null,
      },
      include: { workspace: { select: { byoGatewayCredentialsEnc: true } } },
    });

    if (inv) {
      targetInvoiceId = inv.id;
      if (inv.workspace.byoGatewayCredentialsEnc) {
        const env = getServerEnv();
        secret = decryptSecret(inv.workspace.byoGatewayCredentialsEnc, env.APP_ENCRYPTION_KEY);
      }
    }
  }

  const validSig = verifyPaymentWebhookSignature({
    provider,
    rawBody: params.rawBody,
    headers: params.headers,
    secret,
  });

  if (!validSig) {
    throw new AppError({
      status: 401,
      code: "UNAUTHORIZED",
      message: "Tanda tangan webhook pembayaran tidak valid.",
    });
  }

  const payloadSha256 = sha256Hex(params.rawBody);

  try {
    return await db.$transaction(async (tx) => {
      // Atomic idempotency gate: unique (provider, external_event_id)
      await tx.webhookEvent.create({
        data: {
          provider,
          externalEventId: event.externalEventId,
          eventType: event.eventType,
          payloadSha256,
        },
      });

      if (event.eventType !== "PAYMENT_PAID") {
        if (event.targetType === "SUBSCRIPTION" && event.eventType === "PAYMENT_FAILED") {
          await tx.billingTransaction.updateMany({
            where: { providerRef: event.referenceId, status: "PENDING" },
            data: { status: "FAILED" },
          });
        }
        return { received: true, duplicate: false, action: `ignored:${event.eventType}` };
      }

      if (event.targetType === "SUBSCRIPTION") {
        const billingTx = await tx.billingTransaction.findUnique({
          where: { providerRef: event.referenceId },
        });
        if (!billingTx) {
          return { received: true, duplicate: false, action: "subscription_tx_not_found" };
        }

        const now = new Date();
        const isFounding =
          Number(billingTx.amountIdr) === FOUNDING_MEMBER_OFFER.priceIdr &&
          billingTx.planCode === FOUNDING_MEMBER_OFFER.planCode;
        const months = isFounding ? FOUNDING_MEMBER_OFFER.durationMonths : 1;
        const periodEnd = new Date(now.getTime() + months * 30 * 24 * 60 * 60 * 1000);

        await tx.billingTransaction.update({
          where: { id: billingTx.id },
          data: { status: "PAID", paidAt: now },
        });

        await tx.workspaceSubscription.upsert({
          where: { workspaceId: billingTx.workspaceId },
          update: {
            planCode: billingTx.planCode,
            status: "ACTIVE",
            isFoundingMember: isFounding ? true : undefined,
            currentPeriodStart: now,
            currentPeriodEnd: periodEnd,
          },
          create: {
            workspaceId: billingTx.workspaceId,
            planCode: billingTx.planCode,
            status: "ACTIVE",
            isFoundingMember: isFounding,
            currentPeriodStart: now,
            currentPeriodEnd: periodEnd,
          },
        });

        return { received: true, duplicate: false, action: "subscription_activated" };
      }

      // BYO-Gateway client invoice payment -> mark PAID + cancel all pending reminders atomically
      if (!targetInvoiceId) {
        return { received: true, duplicate: false, action: "invoice_not_found" };
      }

      const updated = await tx.invoice.updateMany({
        where: {
          id: targetInvoiceId,
          status: { in: ["SENT", "PENDING_VERIFICATION", "OVERDUE"] },
        },
        data: {
          status: "PAID",
          paidAt: new Date(),
          paymentMethod: event.paymentChannel,
        },
      });

      if (updated.count > 0) {
        await tx.reminderJob.updateMany({
          where: { invoiceId: targetInvoiceId, status: "PENDING" },
          data: { status: "CANCELLED" },
        });
      }

      return { received: true, duplicate: false, action: "invoice_paid" };
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      // Idempotent duplicate replay -> return 200 without re-running side effects
      return { received: true, duplicate: true, action: "duplicate_skipped" };
    }
    throw error;
  }
}

export async function processMetaWhatsAppWebhook(params: {
  rawBody: string;
  signatureHeader: string | null;
}): Promise<{ updated: number }> {
  const appSecret = process.env.META_WA_APP_SECRET ?? "";
  if (!verifyMetaWebhookSignature(params.rawBody, params.signatureHeader, appSecret)) {
    throw new AppError({
      status: 401,
      code: "UNAUTHORIZED",
      message: "Tanda tangan webhook WhatsApp tidak valid.",
    });
  }

  const payload: unknown = JSON.parse(params.rawBody);
  const updates = extractMetaStatusUpdates(payload);
  let count = 0;

  for (const upd of updates) {
    const res = await db.reminderJob.updateMany({
      where: { providerMessageId: upd.providerMessageId },
      data: {
        status: upd.status,
        ...(upd.errorSummary ? { lastError: upd.errorSummary } : {}),
      },
    });
    count += res.count;
  }

  return { updated: count };
}

