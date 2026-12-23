import crypto from "node:crypto";
import { decryptSecret } from "@/server/crypto";
import { db } from "@/server/db";
import { buildPublicInvoiceUrl, currentPeriodYmWib } from "@/server/domains/invoices";
import { getServerEnv } from "@/server/env";
import { sendTransactionalEmail } from "@/server/providers/email";
import { sendWhatsAppUtilityMessage } from "@/server/providers/whatsapp";
import { privateStorage } from "@/server/storage";
import { formatDateId, formatIdr } from "@/shared/format";
import { PLAN_ENTITLEMENTS } from "@/shared/plans";
import {
  buildWhatsAppOneClickUrl,
  DEFAULT_REMINDER_PRESETS,
  renderReminderTemplate,
} from "@/shared/reminder-presets";

const RETRY_BACKOFF_MS = [2 * 60_000, 10 * 60_000, 30 * 60_000] as const;
const MAX_ATTEMPTS = 3;
const RETENTION_DAYS = 30;

/**
 * Atomically claim due PENDING reminder jobs using PostgreSQL FOR UPDATE SKIP LOCKED.
 * Safe across multiple concurrent worker instances (zero double-claims).
 */
export async function claimPendingReminderJobs(limit = 20): Promise<string[]> {
  const claimed = await db.$queryRaw<Array<{ id: string }>>`
    UPDATE "reminder_jobs"
    SET "status" = 'PROCESSING',
        "locked_at" = NOW(),
        "attempts" = "attempts" + 1,
        "updated_at" = NOW()
    WHERE "id" IN (
      SELECT "id"
      FROM "reminder_jobs"
      WHERE "status" = 'PENDING'
        AND "scheduled_at" <= NOW()
      ORDER BY "scheduled_at" ASC
      LIMIT ${limit}
      FOR UPDATE SKIP LOCKED
    )
    RETURNING "id"
  `;

  return claimed.map((row) => row.id);
}

/**
 * Atomically reserve 1 WhatsApp Cloud API message from the workspace's monthly quota.
 * Returns true if reserved, false if monthly quota is exhausted.
 */
async function tryReserveWaCloudQuota(workspaceId: string, limit: number): Promise<boolean> {
  if (limit <= 0) {
    return false;
  }
  const periodYm = currentPeriodYmWib();

  await db.$executeRaw`
    INSERT INTO "workspace_monthly_usages" ("id", "workspace_id", "period_ym", "active_invoices_count", "wa_messages_sent", "email_messages_sent", "updated_at")
    VALUES (${crypto.randomUUID()}, ${workspaceId}, ${periodYm}, 0, 0, 0, NOW())
    ON CONFLICT ("workspace_id", "period_ym") DO NOTHING
  `;

  const updated = await db.$queryRaw<Array<{ wa_messages_sent: number }>>`
    UPDATE "workspace_monthly_usages"
    SET "wa_messages_sent" = "wa_messages_sent" + 1,
        "updated_at" = NOW()
    WHERE "workspace_id" = ${workspaceId}
      AND "period_ym" = ${periodYm}
      AND "wa_messages_sent" < ${limit}
    RETURNING "wa_messages_sent"
  `;

  return updated.length > 0;
}

async function incrementEmailUsage(workspaceId: string): Promise<void> {
  const periodYm = currentPeriodYmWib();
  await db.workspaceMonthlyUsage.upsert({
    where: { workspaceId_periodYm: { workspaceId, periodYm } },
    update: { emailMessagesSent: { increment: 1 } },
    create: {
      workspaceId,
      periodYm,
      emailMessagesSent: 1,
    },
  });
}

export async function processClaimedReminderJob(jobId: string): Promise<"SENT" | "CANCELLED" | "RETRIED" | "FAILED"> {
  const job = await db.reminderJob.findUnique({
    where: { id: jobId },
    include: {
      invoice: {
        include: {
          client: true,
          workspace: {
            include: {
              subscription: true,
              members: {
                where: { role: "OWNER" },
                include: { user: { select: { email: true } } },
                take: 1,
              },
            },
          },
        },
      },
    },
  });

  if (!job) {
    return "CANCELLED";
  }

  const inv = job.invoice;
  const ws = inv.workspace;

  // Pre-send guard: never nag a client after invoice is paid, voided, draft, paused, or workspace deleted/suspended
  if (
    ws.deletedAt ||
    ws.isSuspended ||
    inv.deletedAt ||
    inv.remindersPaused ||
    inv.status === "PAID" ||
    inv.status === "VOID" ||
    inv.status === "DRAFT" ||
    inv.status === "PENDING_VERIFICATION"
  ) {
    await db.reminderJob.update({
      where: { id: job.id },
      data: { status: "CANCELLED", lockedAt: null },
    });
    return "CANCELLED";
  }

  const env = getServerEnv();
  const rawToken = decryptSecret(inv.publicTokenEnc, env.APP_ENCRYPTION_KEY);
  const publicUrl = buildPublicInvoiceUrl(rawToken);

  const customTemplate = await db.reminderTemplate.findUnique({
    where: {
      workspaceId_tone_offsetDays: {
        workspaceId: ws.id,
        tone: inv.reminderTone,
        offsetDays: job.offsetDays === 999 ? 0 : job.offsetDays,
      },
    },
  });

  const fallbackPreset =
    DEFAULT_REMINDER_PRESETS.find(
      (p) => p.tone === inv.reminderTone && p.offsetDays === (job.offsetDays === 999 ? 0 : job.offsetDays),
    ) ?? DEFAULT_REMINDER_PRESETS[0]!;

  const vars = {
    client_name: inv.client.name,
    invoice_number: inv.invoiceNumber,
    amount_idr: formatIdr(inv.totalIdr),
    due_date: formatDateId(inv.dueDate, ws.timezone),
    invoice_url: publicUrl,
    workspace_name: ws.name,
  };

  const subject = renderReminderTemplate(
    customTemplate?.subjectTemplate ?? fallbackPreset.subjectTemplate,
    vars,
  );
  const bodyText = renderReminderTemplate(
    customTemplate?.bodyTemplate ?? fallbackPreset.bodyTemplate,
    vars,
  );

  const ownerEmail = ws.members[0]?.user.email ?? null;
  const planCode = ws.subscription?.planCode ?? "FREE";
  const entitlements = PLAN_ENTITLEMENTS[planCode];

  try {
    if (job.channel === "EMAIL") {
      if (!inv.client.email) {
        await db.reminderJob.update({
          where: { id: job.id },
          data: { status: "CANCELLED", lastError: "Klien tidak memiliki alamat email", lockedAt: null },
        });
        return "CANCELLED";
      }
      const res = await sendTransactionalEmail({
        to: inv.client.email,
        subject,
        text: bodyText,
      });
      await incrementEmailUsage(ws.id);
      await db.reminderJob.update({
        where: { id: job.id },
        data: {
          status: "SENT",
          sentAt: new Date(),
          providerMessageId: res.messageId,
          lockedAt: null,
          lastError: null,
        },
      });
      return "SENT";
    }

    if (job.channel === "WA_ONE_CLICK_DIGEST") {
      const waLink = buildWhatsAppOneClickUrl(inv.client.whatsappNumber, bodyText);
      if (ownerEmail) {
        const res = await sendTransactionalEmail({
          to: ownerEmail,
          subject: `Siap 1-Klik WA: ${inv.invoiceNumber} (${inv.client.name})`,
          text: `Waktunya mengirim pengingat ${inv.reminderTone} untuk ${inv.invoiceNumber} (${formatIdr(inv.totalIdr)}).\n\nKlik untuk kirim lewat WhatsApp Anda:\n${waLink}\n\nPratinjau pesan:\n${bodyText}`,
        });
        await incrementEmailUsage(ws.id);
        await db.reminderJob.update({
          where: { id: job.id },
          data: {
            status: "SENT",
            sentAt: new Date(),
            providerMessageId: res.messageId,
            lockedAt: null,
            lastError: null,
          },
        });
      } else {
        await db.reminderJob.update({
          where: { id: job.id },
          data: { status: "SENT", sentAt: new Date(), lockedAt: null },
        });
      }
      return "SENT";
    }

    // WA_CLOUD_API (PRO & BUSINESS tiers)
    const hasByoWaba = Boolean(ws.byoWabaCredentialsEnc && entitlements.canUseByoWaba);
    const quotaReserved = hasByoWaba
      ? true
      : await tryReserveWaCloudQuota(ws.id, entitlements.maxWaCloudMessagesPerMonth);

    if (!quotaReserved) {
      // Graceful fallback when WA quota is exhausted: send email + notify owner without failing silently
      if (inv.client.email) {
        await sendTransactionalEmail({ to: inv.client.email, subject, text: bodyText });
        await incrementEmailUsage(ws.id);
      }
      if (ownerEmail) {
        const waLink = buildWhatsAppOneClickUrl(inv.client.whatsappNumber, bodyText);
        await sendTransactionalEmail({
          to: ownerEmail,
          subject: `Kuota WA Cloud API habis — fallback 1-Klik WA (${inv.invoiceNumber})`,
          text: `Kuota bulanan WA Cloud API workspace ${ws.name} telah habis. Gunakan 1-Klik WA berikut untuk ${inv.invoiceNumber}:\n${waLink}`,
        });
      }
      await db.reminderJob.update({
        where: { id: job.id },
        data: {
          status: "SENT",
          sentAt: new Date(),
          lockedAt: null,
          lastError: "WA_QUOTA_EXHAUSTED_FALLBACK_EMAIL",
        },
      });
      return "SENT";
    }

    const byoToken =
      hasByoWaba && ws.byoWabaCredentialsEnc
        ? decryptSecret(ws.byoWabaCredentialsEnc, env.APP_ENCRYPTION_KEY)
        : undefined;

    const waResult = await sendWhatsAppUtilityMessage({
      toE164: inv.client.whatsappNumber,
      bodyText,
      accessToken: byoToken,
    });

    await db.reminderJob.update({
      where: { id: job.id },
      data: {
        status: "SENT",
        sentAt: new Date(),
        providerMessageId: waResult.providerMessageId,
        lockedAt: null,
        lastError: null,
      },
    });
    return "SENT";
  } catch (error) {
    const safeErr = error instanceof Error ? error.message.slice(0, 200) : "Provider dispatch error";
    if (job.attempts < MAX_ATTEMPTS) {
      const backoff = RETRY_BACKOFF_MS[Math.min(job.attempts - 1, RETRY_BACKOFF_MS.length - 1)]!;
      await db.reminderJob.update({
        where: { id: job.id },
        data: {
          status: "PENDING",
          scheduledAt: new Date(Date.now() + backoff),
          lockedAt: null,
          lastError: safeErr,
        },
      });
      return "RETRIED";
    }

    await db.reminderJob.update({
      where: { id: job.id },
      data: {
        status: "FAILED",
        lockedAt: null,
        lastError: safeErr,
      },
    });
    return "FAILED";
  }
}

export async function runReminderDispatchCycle(batchSize = 20): Promise<{
  claimed: number;
  sent: number;
  cancelled: number;
  retried: number;
  failed: number;
}> {
  const ids = await claimPendingReminderJobs(batchSize);
  const stats = { claimed: ids.length, sent: 0, cancelled: 0, retried: 0, failed: 0 };

  for (const id of ids) {
    const outcome = await processClaimedReminderJob(id);
    if (outcome === "SENT") stats.sent++;
    else if (outcome === "CANCELLED") stats.cancelled++;
    else if (outcome === "RETRIED") stats.retried++;
    else stats.failed++;
  }

  return stats;
}

/**
 * Mark SENT invoices past their due_date (in Asia/Jakarta date boundary) as OVERDUE.
 */
export async function sweepOverdueInvoices(now = new Date()): Promise<number> {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
  const todayWibDate = new Date(`${parts}T00:00:00.000Z`);

  const result = await db.invoice.updateMany({
    where: {
      status: "SENT",
      deletedAt: null,
      dueDate: { lt: todayWibDate },
    },
    data: { status: "OVERDUE" },
  });

  return result.count;
}

/**
 * Purge expired idempotency keys and hard-delete soft-deleted workspaces past the 30-day TTL.
 * Preserves `billing_transactions` independently for 5-year audit compliance.
 */
export async function runRetentionPurge(now = new Date()): Promise<{
  expiredKeysDeleted: number;
  workspacesPurged: number;
  workspacesFailed: number;
}> {
  const expiredKeys = await db.idempotencyKey.deleteMany({
    where: { expiresAt: { lt: now } },
  });

  const cutoff = new Date(now.getTime() - RETENTION_DAYS * 24 * 60 * 60 * 1000);
  const candidates = await db.workspace.findMany({
    where: {
      deletedAt: { lte: cutoff },
      purgeStatus: { in: ["PENDING_PURGE", "PURGE_FAILED"] },
    },
    include: {
      paymentProofs: { select: { r2ObjectKey: true } },
      invoices: { select: { pdfR2Key: true } },
    },
    take: 25,
  });

  let workspacesPurged = 0;
  let workspacesFailed = 0;

  for (const ws of candidates) {
    const keysToDelete = [
      ...(ws.logoR2Key ? [ws.logoR2Key] : []),
      ...ws.paymentProofs.map((p) => p.r2ObjectKey),
      ...ws.invoices.flatMap((i) => (i.pdfR2Key ? [i.pdfR2Key] : [])),
    ];

    try {
      for (const key of keysToDelete) {
        await privateStorage.deleteObject(key);
      }

      // Hard-delete operational workspace + cascaded PII (clients, invoices, proofs, reminders)
      // BillingTransaction rows have no cascade FK and remain intact for 5-year audit retention.
      await db.workspace.delete({ where: { id: ws.id } });
      workspacesPurged++;
    } catch (error) {
      workspacesFailed++;
      await db.workspace.update({
        where: { id: ws.id },
        data: {
          purgeStatus: "PURGE_FAILED",
          purgeAttempts: { increment: 1 },
          lastPurgeError: error instanceof Error ? error.message.slice(0, 200) : "Storage purge failed",
        },
      });
    }
  }

  return {
    expiredKeysDeleted: expiredKeys.count,
    workspacesPurged,
    workspacesFailed,
  };
}

