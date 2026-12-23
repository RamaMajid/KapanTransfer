import crypto from "node:crypto";
import type {
  InvoiceStatus,
  PaymentMethod,
  PlanCode,
  Prisma,
  ReminderChannel,
  ReminderTone,
} from "@prisma/client";
import type { z } from "zod";
import type { WorkspaceAuthContext } from "@/server/auth-guard";
import { decryptSecret, encryptSecret, generateHighEntropyToken, sha256Hex } from "@/server/crypto";
import { db } from "@/server/db";
import { getServerEnv } from "@/server/env";
import { AppError } from "@/server/errors";
import { sendTransactionalEmail } from "@/server/providers/email";
import { generateInvoicePdfBuffer } from "@/server/providers/pdf";
import { privateStorage, validateProofUploadBuffer } from "@/server/storage";
import { formatDateId, formatIdr } from "@/shared/format";
import { PLAN_ENTITLEMENTS } from "@/shared/plans";
import {
  buildWhatsAppOneClickUrl,
  DEFAULT_REMINDER_PRESETS,
  renderReminderTemplate,
} from "@/shared/reminder-presets";
import type {
  createInvoiceSchema,
  markPaidSchema,
  rejectProofSchema,
  updateInvoiceSchema,
} from "@/shared/schemas/domain";

const DEFAULT_OFFSETS = [-3, 0, 3, 7] as const;
const MANUAL_REMINDER_COOLDOWN_MS = 10 * 60 * 1000;

export function currentPeriodYmWib(now = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
  }).formatToParts(now);
  const year = parts.find((p) => p.type === "year")?.value ?? String(now.getUTCFullYear());
  const month = parts.find((p) => p.type === "month")?.value ?? "01";
  return `${year}-${month}`;
}

export function buildPublicInvoiceUrl(rawToken: string): string {
  const base = (process.env.APP_URL ?? "http://localhost:3000").replace(/\/+$/, "");
  return `${base}/i/${rawToken}`;
}

/**
 * Compute scheduled timestamp in UTC for 09:00 WIB (02:00 UTC) on (dueDate + offsetDays).
 */
export function computeScheduledAtWib(dueDate: Date, offsetDays: number): Date {
  const utc = Date.UTC(
    dueDate.getUTCFullYear(),
    dueDate.getUTCMonth(),
    dueDate.getUTCDate() + offsetDays,
    2, // 09:00 WIB = 02:00 UTC
    0,
    0,
    0,
  );
  return new Date(utc);
}

/**
 * Lock workspace monthly usage row with FOR UPDATE and increment active invoice count if within plan limit.
 */
async function reserveMonthlyActiveInvoiceQuota(
  tx: Prisma.TransactionClient,
  workspaceId: string,
  planCode: PlanCode,
  countToAdd: number,
): Promise<void> {
  const periodYm = currentPeriodYmWib();
  const limit = PLAN_ENTITLEMENTS[planCode].maxActiveInvoicesPerMonth;

  await tx.$executeRaw`
    INSERT INTO "workspace_monthly_usages" ("id", "workspace_id", "period_ym", "active_invoices_count", "wa_messages_sent", "email_messages_sent", "updated_at")
    VALUES (${crypto.randomUUID()}, ${workspaceId}, ${periodYm}, 0, 0, 0, NOW())
    ON CONFLICT ("workspace_id", "period_ym") DO NOTHING
  `;

  const locked = await tx.$queryRaw<Array<{ id: string; active_invoices_count: number }>>`
    SELECT "id", "active_invoices_count"
    FROM "workspace_monthly_usages"
    WHERE "workspace_id" = ${workspaceId} AND "period_ym" = ${periodYm}
    FOR UPDATE
  `;

  const current = locked[0]?.active_invoices_count ?? 0;
  if (current + countToAdd > limit) {
    throw new AppError({
      status: 403,
      code: "PLAN_LIMIT_REACHED",
      message: `Batas ${limit} invoice aktif/bulan pada paket ${PLAN_ENTITLEMENTS[planCode].displayName} telah tercapai. Silakan upgrade paket.`,
    });
  }

  await tx.workspaceMonthlyUsage.update({
    where: { workspaceId_periodYm: { workspaceId, periodYm } },
    data: { activeInvoicesCount: { increment: countToAdd } },
  });
}

async function scheduleReminderJobsForInvoice(
  tx: Prisma.TransactionClient,
  params: {
    workspaceId: string;
    invoiceId: string;
    dueDate: Date;
    planCode: PlanCode;
    hasClientEmail: boolean;
  },
): Promise<void> {
  const now = new Date();
  const channels: ReminderChannel[] = [];
  if (params.hasClientEmail) {
    channels.push("EMAIL");
  }
  if (PLAN_ENTITLEMENTS[params.planCode].maxWaCloudMessagesPerMonth > 0) {
    channels.push("WA_CLOUD_API");
  } else {
    channels.push("WA_ONE_CLICK_DIGEST");
  }

  const jobs: Prisma.ReminderJobCreateManyInput[] = [];
  for (const offsetDays of DEFAULT_OFFSETS) {
    const scheduledAt = computeScheduledAtWib(params.dueDate, offsetDays);
    // Avoid scheduling reminders already in the deep past (except H-0 today if still upcoming)
    if (scheduledAt.getTime() < now.getTime() - 12 * 60 * 60 * 1000 && offsetDays < 0) {
      continue;
    }
    const dateKey = scheduledAt.toISOString().slice(0, 10);
    for (const channel of channels) {
      jobs.push({
        workspaceId: params.workspaceId,
        invoiceId: params.invoiceId,
        channel,
        offsetDays,
        scheduledAt: scheduledAt.getTime() < now.getTime() ? now : scheduledAt,
        status: "PENDING",
        idempotencyKey: `${params.invoiceId}:${channel}:${offsetDays}:${dateKey}`,
      });
    }
  }

  if (jobs.length > 0) {
    await tx.reminderJob.createMany({
      data: jobs,
      skipDuplicates: true,
    });
  }
}

async function generateNextInvoiceNumbers(
  tx: Prisma.TransactionClient,
  workspaceId: string,
  prefix: string,
  count: number,
): Promise<string[]> {
  const year = new Date().getUTCFullYear();
  const yearPrefix = `${prefix}-${year}-`;

  // Lock workspace row so sequential invoice numbering never collides under concurrency
  await tx.$queryRaw`SELECT "id" FROM "workspaces" WHERE "id" = ${workspaceId} FOR UPDATE`;

  const existingCount = await tx.invoice.count({
    where: {
      workspaceId,
      invoiceNumber: { startsWith: yearPrefix },
    },
  });

  const numbers: string[] = [];
  for (let i = 1; i <= count; i++) {
    numbers.push(`${yearPrefix}${String(existingCount + i).padStart(4, "0")}`);
  }
  return numbers;
}

function serializeInvoiceSummary(inv: {
  id: string;
  invoiceNumber: string;
  parentGroupId: string | null;
  installmentLabel: string | null;
  status: InvoiceStatus;
  currency: string;
  subtotalIdr: bigint;
  discountIdr: bigint;
  taxIdr: bigint;
  totalIdr: bigint;
  dueDate: Date;
  issuedAt: Date | null;
  paidAt: Date | null;
  paymentMethod: PaymentMethod | null;
  reminderTone: ReminderTone;
  remindersPaused: boolean;
  client: { id: string; name: string; companyName: string | null; whatsappNumber: string };
  createdAt: Date;
}) {
  return {
    id: inv.id,
    invoiceNumber: inv.invoiceNumber,
    parentGroupId: inv.parentGroupId,
    installmentLabel: inv.installmentLabel,
    status: inv.status,
    currency: inv.currency,
    subtotalIdr: Number(inv.subtotalIdr),
    discountIdr: Number(inv.discountIdr),
    taxIdr: Number(inv.taxIdr),
    totalIdr: Number(inv.totalIdr),
    dueDate: inv.dueDate.toISOString().slice(0, 10),
    issuedAt: inv.issuedAt?.toISOString() ?? null,
    paidAt: inv.paidAt?.toISOString() ?? null,
    paymentMethod: inv.paymentMethod,
    reminderTone: inv.reminderTone,
    remindersPaused: inv.remindersPaused,
    client: inv.client,
    createdAt: inv.createdAt.toISOString(),
  };
}

export async function listInvoices(
  ctx: WorkspaceAuthContext,
  params: { cursor?: string; limit: number; status?: InvoiceStatus; q?: string },
) {
  const search = params.q?.trim();
  const where: Prisma.InvoiceWhereInput = {
    workspaceId: ctx.workspaceId,
    deletedAt: null,
    ...(params.status ? { status: params.status } : {}),
    ...(search
      ? {
          OR: [
            { invoiceNumber: { contains: search, mode: "insensitive" } },
            { installmentLabel: { contains: search, mode: "insensitive" } },
            { client: { name: { contains: search, mode: "insensitive" } } },
          ],
        }
      : {}),
  };

  const [rows, pendingAgg, overdueAgg, paidThisMonthAgg] = await Promise.all([
    db.invoice.findMany({
      where,
      include: {
        client: {
          select: { id: true, name: true, companyName: true, whatsappNumber: true },
        },
      },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: params.limit + 1,
      ...(params.cursor ? { cursor: { id: params.cursor }, skip: 1 } : {}),
    }),
    db.invoice.aggregate({
      where: {
        workspaceId: ctx.workspaceId,
        deletedAt: null,
        status: { in: ["SENT", "PENDING_VERIFICATION"] },
      },
      _sum: { totalIdr: true },
      _count: { id: true },
    }),
    db.invoice.aggregate({
      where: {
        workspaceId: ctx.workspaceId,
        deletedAt: null,
        status: "OVERDUE",
      },
      _sum: { totalIdr: true },
      _count: { id: true },
    }),
    db.invoice.aggregate({
      where: {
        workspaceId: ctx.workspaceId,
        deletedAt: null,
        status: "PAID",
        paidAt: { gte: new Date(Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth(), 1)) },
      },
      _sum: { totalIdr: true },
      _count: { id: true },
    }),
  ]);

  const hasMore = rows.length > params.limit;
  const items = hasMore ? rows.slice(0, params.limit) : rows;
  const nextCursor = hasMore ? items[items.length - 1]?.id ?? null : null;

  return {
    summary: {
      pendingTotalIdr: Number(pendingAgg._sum.totalIdr ?? BigInt(0)),
      pendingCount: pendingAgg._count.id,
      overdueTotalIdr: Number(overdueAgg._sum.totalIdr ?? BigInt(0)),
      overdueCount: overdueAgg._count.id,
      paidThisMonthTotalIdr: Number(paidThisMonthAgg._sum.totalIdr ?? BigInt(0)),
      paidThisMonthCount: paidThisMonthAgg._count.id,
    },
    items: items.map(serializeInvoiceSummary),
    nextCursor,
  };
}

export async function createInvoices(
  ctx: WorkspaceAuthContext,
  input: z.infer<typeof createInvoiceSchema>,
) {
  const client = await db.client.findFirst({
    where: { id: input.clientId, workspaceId: ctx.workspaceId, deletedAt: null },
  });
  if (!client) {
    throw new AppError({
      status: 404,
      code: "NOT_FOUND",
      message: "Klien tidak ditemukan di workspace Anda.",
    });
  }

  const computedItems = input.items.map((item, idx) => ({
    sortOrder: idx + 1,
    description: item.description,
    quantity: item.quantity,
    unitPriceIdr: BigInt(item.unitPriceIdr),
    lineTotalIdr: BigInt(Math.round(item.quantity * item.unitPriceIdr)),
  }));

  const subtotalIdr = computedItems.reduce((sum, i) => sum + i.lineTotalIdr, BigInt(0));
  const discountIdr = BigInt(input.discountIdr);
  const taxIdr = BigInt(input.taxIdr);
  const grandTotalIdr = subtotalIdr - discountIdr + taxIdr;

  if (grandTotalIdr <= BigInt(0)) {
    throw new AppError({
      status: 422,
      code: "VALIDATION_ERROR",
      message: "Total tagihan harus lebih besar dari Rp 0.",
      fields: { discountIdr: ["Diskon tidak boleh melebihi subtotal tagihan."] },
    });
  }

  if (input.installments) {
    const splitSum = input.installments.reduce((acc, s) => acc + BigInt(s.amountIdr), BigInt(0));
    if (splitSum !== grandTotalIdr) {
      throw new AppError({
        status: 422,
        code: "VALIDATION_ERROR",
        message: "Total nominal seluruh termin harus sama persis dengan total tagihan.",
        fields: {
          installments: [
            `Jumlah termin (${formatIdr(splitSum)}) tidak sama dengan total (${formatIdr(grandTotalIdr)}).`,
          ],
        },
      });
    }
  }

  const env = getServerEnv();
  const specs = input.installments
    ? input.installments.map((s) => ({
        installmentLabel: s.label,
        dueDate: new Date(`${s.dueDate}T00:00:00.000Z`),
        subtotalIdr: BigInt(s.amountIdr),
        discountIdr: BigInt(0),
        taxIdr: BigInt(0),
        totalIdr: BigInt(s.amountIdr),
        items: [
          {
            sortOrder: 1,
            description: `${s.label} — ${computedItems.map((i) => i.description).join(", ")}`.slice(0, 300),
            quantity: 1,
            unitPriceIdr: BigInt(s.amountIdr),
            lineTotalIdr: BigInt(s.amountIdr),
          },
        ],
      }))
    : [
        {
          installmentLabel: null as string | null,
          dueDate: new Date(`${input.dueDate}T00:00:00.000Z`),
          subtotalIdr,
          discountIdr,
          taxIdr,
          totalIdr: grandTotalIdr,
          items: computedItems,
        },
      ];

  const parentGroupId = specs.length > 1 ? `grp_${crypto.randomUUID()}` : null;

  return db.$transaction(async (tx) => {
    const workspace = await tx.workspace.findUniqueOrThrow({
      where: { id: ctx.workspaceId },
      select: { invoicePrefix: true },
    });

    if (input.sendImmediately) {
      await reserveMonthlyActiveInvoiceQuota(tx, ctx.workspaceId, ctx.planCode, specs.length);
    }

    const invoiceNumbers = await generateNextInvoiceNumbers(
      tx,
      ctx.workspaceId,
      workspace.invoicePrefix,
      specs.length,
    );

    const createdList = [];
    for (let i = 0; i < specs.length; i++) {
      const spec = specs[i]!;
      const invNumber = invoiceNumbers[i]!;
      const rawToken = generateHighEntropyToken(32);

      const inv = await tx.invoice.create({
        data: {
          workspaceId: ctx.workspaceId,
          clientId: client.id,
          parentGroupId,
          installmentLabel: spec.installmentLabel,
          invoiceNumber: invNumber,
          publicTokenHash: sha256Hex(rawToken),
          publicTokenEnc: encryptSecret(rawToken, env.APP_ENCRYPTION_KEY),
          status: input.sendImmediately ? "SENT" : "DRAFT",
          currency: "IDR",
          subtotalIdr: spec.subtotalIdr,
          discountIdr: spec.discountIdr,
          taxIdr: spec.taxIdr,
          totalIdr: spec.totalIdr,
          dueDate: spec.dueDate,
          issuedAt: input.sendImmediately ? new Date() : null,
          reminderTone: input.reminderTone,
          notes: input.notes ?? null,
          byoPaymentUrl: input.byoPaymentUrl ?? null,
          items: { create: spec.items },
        },
        include: {
          client: {
            select: { id: true, name: true, companyName: true, whatsappNumber: true },
          },
        },
      });

      if (input.sendImmediately) {
        await scheduleReminderJobsForInvoice(tx, {
          workspaceId: ctx.workspaceId,
          invoiceId: inv.id,
          dueDate: inv.dueDate,
          planCode: ctx.planCode,
          hasClientEmail: Boolean(client.email),
        });
      }

      createdList.push({
        ...serializeInvoiceSummary(inv),
        publicUrl: buildPublicInvoiceUrl(rawToken),
      });
    }

    return createdList;
  });
}

export async function getInvoiceDetail(ctx: WorkspaceAuthContext, invoiceId: string) {
  const inv = await db.invoice.findFirst({
    where: { id: invoiceId, workspaceId: ctx.workspaceId, deletedAt: null },
    include: {
      client: true,
      items: { orderBy: { sortOrder: "asc" } },
      reminderJobs: { orderBy: { scheduledAt: "asc" } },
      paymentProofs: { orderBy: { createdAt: "desc" } },
    },
  });

  if (!inv) {
    throw new AppError({
      status: 404,
      code: "NOT_FOUND",
      message: "Invoice tidak ditemukan.",
    });
  }

  const env = getServerEnv();
  const rawToken = decryptSecret(inv.publicTokenEnc, env.APP_ENCRYPTION_KEY);
  const publicUrl = buildPublicInvoiceUrl(rawToken);

  const preset =
    DEFAULT_REMINDER_PRESETS.find((p) => p.tone === inv.reminderTone && p.offsetDays === 0) ??
    DEFAULT_REMINDER_PRESETS[0]!;
  const waPreviewText = renderReminderTemplate(preset.bodyTemplate, {
    client_name: inv.client.name,
    invoice_number: inv.invoiceNumber,
    amount_idr: formatIdr(inv.totalIdr),
    due_date: formatDateId(inv.dueDate, ctx.workspaceTimezone),
    invoice_url: publicUrl,
    workspace_name: ctx.workspaceName,
  });

  return {
    ...serializeInvoiceSummary(inv),
    notes: inv.notes,
    byoPaymentUrl: inv.byoPaymentUrl,
    publicUrl,
    whatsappOneClickUrl: buildWhatsAppOneClickUrl(inv.client.whatsappNumber, waPreviewText),
    whatsappPreviewText: waPreviewText,
    items: inv.items.map((it) => ({
      id: it.id,
      sortOrder: it.sortOrder,
      description: it.description,
      quantity: Number(it.quantity),
      unitPriceIdr: Number(it.unitPriceIdr),
      lineTotalIdr: Number(it.lineTotalIdr),
    })),
    reminders: inv.reminderJobs.map((j) => ({
      id: j.id,
      channel: j.channel,
      offsetDays: j.offsetDays,
      scheduledAt: j.scheduledAt.toISOString(),
      status: j.status,
      sentAt: j.sentAt?.toISOString() ?? null,
    })),
    paymentProofs: inv.paymentProofs.map((p) => ({
      id: p.id,
      mimeType: p.mimeType,
      sizeBytes: p.sizeBytes,
      payerNote: p.payerNote,
      reviewStatus: p.reviewStatus,
      rejectionReason: p.rejectionReason,
      createdAt: p.createdAt.toISOString(),
    })),
  };
}

export async function updateInvoice(
  ctx: WorkspaceAuthContext,
  invoiceId: string,
  input: z.infer<typeof updateInvoiceSchema>,
) {
  const existing = await db.invoice.findFirst({
    where: { id: invoiceId, workspaceId: ctx.workspaceId, deletedAt: null },
  });
  if (!existing) {
    throw new AppError({
      status: 404,
      code: "NOT_FOUND",
      message: "Invoice tidak ditemukan.",
    });
  }
  if (existing.status === "PAID" || existing.status === "VOID") {
    throw new AppError({
      status: 409,
      code: "INVALID_STATE_TRANSITION",
      message: "Invoice yang sudah lunas atau dibatalkan tidak dapat diubah.",
    });
  }

  const updated = await db.invoice.update({
    where: { id: existing.id },
    data: {
      ...(input.dueDate !== undefined ? { dueDate: new Date(`${input.dueDate}T00:00:00.000Z`) } : {}),
      ...(input.reminderTone !== undefined ? { reminderTone: input.reminderTone } : {}),
      ...(input.remindersPaused !== undefined ? { remindersPaused: input.remindersPaused } : {}),
      ...(input.notes !== undefined ? { notes: input.notes } : {}),
      ...(input.byoPaymentUrl !== undefined ? { byoPaymentUrl: input.byoPaymentUrl } : {}),
    },
    include: {
      client: { select: { id: true, name: true, companyName: true, whatsappNumber: true } },
    },
  });

  return serializeInvoiceSummary(updated);
}

export async function sendInvoice(ctx: WorkspaceAuthContext, invoiceId: string) {
  const env = getServerEnv();
  return db.$transaction(async (tx) => {
    const inv = await tx.invoice.findFirst({
      where: { id: invoiceId, workspaceId: ctx.workspaceId, deletedAt: null },
      include: { client: true },
    });
    if (!inv) {
      throw new AppError({
        status: 404,
        code: "NOT_FOUND",
        message: "Invoice tidak ditemukan.",
      });
    }
    if (inv.status !== "DRAFT") {
      throw new AppError({
        status: 409,
        code: "INVALID_STATE_TRANSITION",
        message: `Hanya invoice DRAFT yang dapat diterbitkan (status saat ini: ${inv.status}).`,
      });
    }

    await reserveMonthlyActiveInvoiceQuota(tx, ctx.workspaceId, ctx.planCode, 1);

    const updated = await tx.invoice.update({
      where: { id: inv.id },
      data: { status: "SENT", issuedAt: new Date() },
      include: {
        client: { select: { id: true, name: true, companyName: true, whatsappNumber: true } },
      },
    });

    await scheduleReminderJobsForInvoice(tx, {
      workspaceId: ctx.workspaceId,
      invoiceId: inv.id,
      dueDate: inv.dueDate,
      planCode: ctx.planCode,
      hasClientEmail: Boolean(inv.client.email),
    });

    const rawToken = decryptSecret(inv.publicTokenEnc, env.APP_ENCRYPTION_KEY);
    return {
      ...serializeInvoiceSummary(updated),
      publicUrl: buildPublicInvoiceUrl(rawToken),
    };
  });
}

export async function voidInvoice(ctx: WorkspaceAuthContext, invoiceId: string) {
  return db.$transaction(async (tx) => {
    const inv = await tx.invoice.findFirst({
      where: { id: invoiceId, workspaceId: ctx.workspaceId, deletedAt: null },
    });
    if (!inv) {
      throw new AppError({
        status: 404,
        code: "NOT_FOUND",
        message: "Invoice tidak ditemukan.",
      });
    }
    if (inv.status === "PAID") {
      throw new AppError({
        status: 409,
        code: "INVALID_STATE_TRANSITION",
        message: "Invoice yang sudah lunas tidak dapat dibatalkan.",
      });
    }

    await tx.reminderJob.updateMany({
      where: { invoiceId: inv.id, status: "PENDING" },
      data: { status: "CANCELLED" },
    });

    const updated = await tx.invoice.update({
      where: { id: inv.id },
      data: { status: "VOID", voidedAt: new Date() },
      include: {
        client: { select: { id: true, name: true, companyName: true, whatsappNumber: true } },
      },
    });
    return serializeInvoiceSummary(updated);
  });
}

export async function markInvoicePaid(
  ctx: WorkspaceAuthContext,
  invoiceId: string,
  input: z.infer<typeof markPaidSchema>,
) {
  return db.$transaction(async (tx) => {
    const inv = await tx.invoice.findFirst({
      where: { id: invoiceId, workspaceId: ctx.workspaceId, deletedAt: null },
    });
    if (!inv) {
      throw new AppError({
        status: 404,
        code: "NOT_FOUND",
        message: "Invoice tidak ditemukan.",
      });
    }
    if (inv.status === "PAID" || inv.status === "VOID" || inv.status === "DRAFT") {
      throw new AppError({
        status: 409,
        code: "INVALID_STATE_TRANSITION",
        message: `Invoice berstatus ${inv.status} tidak dapat ditandai lunas.`,
      });
    }

    if (input.proofId) {
      await tx.paymentProof.updateMany({
        where: { id: input.proofId, invoiceId: inv.id, workspaceId: ctx.workspaceId },
        data: {
          reviewStatus: "APPROVED",
          reviewedByUserId: ctx.userId,
          reviewedAt: new Date(),
        },
      });
    } else {
      await tx.paymentProof.updateMany({
        where: { invoiceId: inv.id, reviewStatus: "PENDING" },
        data: {
          reviewStatus: "APPROVED",
          reviewedByUserId: ctx.userId,
          reviewedAt: new Date(),
        },
      });
    }

    await tx.reminderJob.updateMany({
      where: { invoiceId: inv.id, status: "PENDING" },
      data: { status: "CANCELLED" },
    });

    const updated = await tx.invoice.update({
      where: { id: inv.id },
      data: {
        status: "PAID",
        paidAt: new Date(),
        paymentMethod: input.paymentMethod,
      },
      include: {
        client: { select: { id: true, name: true, companyName: true, whatsappNumber: true } },
      },
    });

    return serializeInvoiceSummary(updated);
  });
}

export async function rejectInvoiceProof(
  ctx: WorkspaceAuthContext,
  invoiceId: string,
  input: z.infer<typeof rejectProofSchema>,
) {
  return db.$transaction(async (tx) => {
    const inv = await tx.invoice.findFirst({
      where: { id: invoiceId, workspaceId: ctx.workspaceId, deletedAt: null },
    });
    if (!inv) {
      throw new AppError({
        status: 404,
        code: "NOT_FOUND",
        message: "Invoice tidak ditemukan.",
      });
    }
    if (inv.status !== "PENDING_VERIFICATION") {
      throw new AppError({
        status: 409,
        code: "INVALID_STATE_TRANSITION",
        message: "Hanya invoice berstatus menunggu verifikasi yang dapat ditolak buktinya.",
      });
    }

    const proof = await tx.paymentProof.findFirst({
      where: { id: input.proofId, invoiceId: inv.id, workspaceId: ctx.workspaceId },
    });
    if (!proof) {
      throw new AppError({
        status: 404,
        code: "NOT_FOUND",
        message: "Bukti transfer tidak ditemukan.",
      });
    }

    await tx.paymentProof.update({
      where: { id: proof.id },
      data: {
        reviewStatus: "REJECTED",
        rejectionReason: input.reason,
        reviewedByUserId: ctx.userId,
        reviewedAt: new Date(),
      },
    });

    const todayUtc = new Date(
      Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth(), new Date().getUTCDate()),
    );
    const nextStatus: InvoiceStatus = inv.dueDate < todayUtc ? "OVERDUE" : "SENT";

    const updated = await tx.invoice.update({
      where: { id: inv.id },
      data: { status: nextStatus },
      include: {
        client: { select: { id: true, name: true, companyName: true, whatsappNumber: true } },
      },
    });
    return serializeInvoiceSummary(updated);
  });
}

export async function getPaymentProofSignedUrl(
  ctx: WorkspaceAuthContext,
  invoiceId: string,
  proofId: string,
) {
  const proof = await db.paymentProof.findFirst({
    where: {
      id: proofId,
      invoiceId,
      workspaceId: ctx.workspaceId,
    },
    select: { r2ObjectKey: true },
  });

  if (!proof) {
    throw new AppError({
      status: 404,
      code: "NOT_FOUND",
      message: "Bukti transfer tidak ditemukan.",
    });
  }

  return privateStorage.getSignedReadUrl(proof.r2ObjectKey, 300);
}

export async function triggerManualReminderNow(ctx: WorkspaceAuthContext, invoiceId: string) {
  const inv = await db.invoice.findFirst({
    where: { id: invoiceId, workspaceId: ctx.workspaceId, deletedAt: null },
    include: { client: true },
  });
  if (!inv) {
    throw new AppError({
      status: 404,
      code: "NOT_FOUND",
      message: "Invoice tidak ditemukan.",
    });
  }
  if (inv.status !== "SENT" && inv.status !== "OVERDUE") {
    throw new AppError({
      status: 409,
      code: "INVALID_STATE_TRANSITION",
      message: "Pengingat manual hanya dapat dikirim untuk invoice berstatus SENT atau OVERDUE.",
    });
  }

  const recent = await db.reminderJob.findFirst({
    where: {
      invoiceId: inv.id,
      createdAt: { gte: new Date(Date.now() - MANUAL_REMINDER_COOLDOWN_MS) },
      offsetDays: 999,
    },
  });
  if (recent) {
    throw new AppError({
      status: 429,
      code: "RATE_LIMITED",
      message: "Tunggu 10 menit sebelum mengirim pengingat manual ulang untuk invoice yang sama.",
    });
  }

  const channel: ReminderChannel =
    PLAN_ENTITLEMENTS[ctx.planCode].maxWaCloudMessagesPerMonth > 0
      ? "WA_CLOUD_API"
      : inv.client.email
        ? "EMAIL"
        : "WA_ONE_CLICK_DIGEST";

  const job = await db.reminderJob.create({
    data: {
      workspaceId: ctx.workspaceId,
      invoiceId: inv.id,
      channel,
      offsetDays: 999, // manual trigger marker
      scheduledAt: new Date(),
      status: "PENDING",
      idempotencyKey: `${inv.id}:manual:${Date.now()}`,
    },
  });

  return {
    id: job.id,
    channel: job.channel,
    status: job.status,
    scheduledAt: job.scheduledAt.toISOString(),
  };
}

function escapeCsvField(value: string): string {
  // Guard against spreadsheet formula injection (+, -, =, @) as well as CSV quoting
  const safe = /^[=+\-@]/.test(value) ? `'${value}` : value;
  if (/[",\n\r]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

export async function exportInvoicesCsv(ctx: WorkspaceAuthContext, status?: InvoiceStatus): Promise<string> {
  if (!ctx.entitlements.canExportCsv) {
    throw new AppError({
      status: 403,
      code: "PLAN_UPGRADE_REQUIRED",
      message: "Ekspor CSV piutang tersedia mulai paket Pro.",
    });
  }

  const rows = await db.invoice.findMany({
    where: {
      workspaceId: ctx.workspaceId,
      deletedAt: null,
      ...(status ? { status } : {}),
    },
    include: { client: { select: { name: true, companyName: true, whatsappNumber: true } } },
    orderBy: { createdAt: "desc" },
    take: 5000,
  });

  const header = [
    "No Invoice",
    "Termin",
    "Klien",
    "Perusahaan",
    "WhatsApp",
    "Status",
    "Total (IDR)",
    "Jatuh Tempo",
    "Tanggal Lunas",
    "Metode Bayar",
  ].join(",");

  const body = rows.map((r) =>
    [
      r.invoiceNumber,
      r.installmentLabel ?? "",
      r.client.name,
      r.client.companyName ?? "",
      r.client.whatsappNumber,
      r.status,
      String(r.totalIdr),
      r.dueDate.toISOString().slice(0, 10),
      r.paidAt ? r.paidAt.toISOString().slice(0, 10) : "",
      r.paymentMethod ?? "",
    ]
      .map(escapeCsvField)
      .join(","),
  );

  return [header, ...body].join("\n");
}

// --- Public Client Guest Operations (/i/[token]) ---

async function findActivePublicInvoice(rawToken: string) {
  const tokenHash = sha256Hex(rawToken.trim());
  const inv = await db.invoice.findUnique({
    where: { publicTokenHash: tokenHash },
    include: {
      workspace: {
        include: { subscription: true },
      },
      client: {
        select: { name: true, companyName: true },
      },
      items: { orderBy: { sortOrder: "asc" } },
      paymentProofs: {
        orderBy: { createdAt: "desc" },
        take: 1,
        select: { id: true, reviewStatus: true, rejectionReason: true, createdAt: true },
      },
    },
  });

  if (!inv || inv.deletedAt || inv.workspace.deletedAt || inv.workspace.isSuspended || inv.status === "DRAFT") {
    throw new AppError({
      status: 404,
      code: "NOT_FOUND",
      message: "Tautan tagihan tidak ditemukan atau sudah tidak berlaku.",
    });
  }

  return inv;
}

export async function getPublicInvoiceByToken(rawToken: string) {
  const inv = await findActivePublicInvoice(rawToken);
  const planCode = inv.workspace.subscription?.planCode ?? "FREE";

  return {
    invoiceNumber: inv.invoiceNumber,
    installmentLabel: inv.installmentLabel,
    status: inv.status,
    currency: inv.currency,
    subtotalIdr: Number(inv.subtotalIdr),
    discountIdr: Number(inv.discountIdr),
    taxIdr: Number(inv.taxIdr),
    totalIdr: Number(inv.totalIdr),
    dueDate: inv.dueDate.toISOString().slice(0, 10),
    paidAt: inv.paidAt?.toISOString() ?? null,
    notes: inv.notes,
    byoPaymentUrl: inv.byoPaymentUrl,
    workspace: {
      name: inv.workspace.name,
      timezone: inv.workspace.timezone,
      bankAccounts: inv.workspace.bankAccountsJson,
      hasWatermark: PLAN_ENTITLEMENTS[planCode].hasWatermark,
    },
    client: {
      name: inv.client.name,
      companyName: inv.client.companyName,
    },
    items: inv.items.map((it) => ({
      description: it.description,
      quantity: Number(it.quantity),
      unitPriceIdr: Number(it.unitPriceIdr),
      lineTotalIdr: Number(it.lineTotalIdr),
    })),
    latestProof: inv.paymentProofs[0]
      ? {
          reviewStatus: inv.paymentProofs[0].reviewStatus,
          rejectionReason: inv.paymentProofs[0].rejectionReason,
          createdAt: inv.paymentProofs[0].createdAt.toISOString(),
        }
      : null,
  };
}

export async function generatePublicInvoicePdf(rawToken: string): Promise<{ filename: string; buffer: Buffer }> {
  const inv = await findActivePublicInvoice(rawToken);
  const planCode = inv.workspace.subscription?.planCode ?? "FREE";
  const bankAccounts = Array.isArray(inv.workspace.bankAccountsJson)
    ? (inv.workspace.bankAccountsJson as Array<{
        bankName: string;
        accountNumber: string;
        accountHolder: string;
      }>)
    : [];

  const buffer = generateInvoicePdfBuffer({
    workspaceName: inv.workspace.name,
    invoiceNumber: inv.invoiceNumber,
    installmentLabel: inv.installmentLabel,
    status: inv.status,
    clientName: inv.client.name,
    clientCompany: inv.client.companyName,
    dueDate: inv.dueDate,
    paidAt: inv.paidAt,
    items: inv.items.map((it) => ({
      description: it.description,
      quantity: it.quantity.toString(),
      unitPriceIdr: it.unitPriceIdr,
      lineTotalIdr: it.lineTotalIdr,
    })),
    subtotalIdr: inv.subtotalIdr,
    discountIdr: inv.discountIdr,
    taxIdr: inv.taxIdr,
    totalIdr: inv.totalIdr,
    bankAccounts,
    hasWatermark: PLAN_ENTITLEMENTS[planCode].hasWatermark,
    timezone: inv.workspace.timezone,
  });

  return {
    filename: `${inv.invoiceNumber.replace(/[^a-zA-Z0-9_-]/g, "_")}.pdf`,
    buffer,
  };
}

export async function uploadPublicPaymentProof(params: {
  rawToken: string;
  fileBuffer: Buffer;
  payerNote?: string | null;
}) {
  const inv = await findActivePublicInvoice(params.rawToken);
  if (inv.status !== "SENT" && inv.status !== "OVERDUE") {
    throw new AppError({
      status: 409,
      code: "INVALID_STATE_TRANSITION",
      message: "Bukti transfer hanya dapat diunggah untuk tagihan yang masih menunggu pembayaran.",
    });
  }

  const validated = validateProofUploadBuffer(params.fileBuffer);
  const objectKey = `proofs/${inv.workspaceId}/${inv.id}/${crypto.randomUUID()}.${validated.ext}`;

  await privateStorage.putObject(objectKey, validated.buffer, validated.mimeType);

  try {
    const proof = await db.$transaction(async (tx) => {
      const created = await tx.paymentProof.create({
        data: {
          workspaceId: inv.workspaceId,
          invoiceId: inv.id,
          r2ObjectKey: objectKey,
          contentSha256: validated.sha256,
          mimeType: validated.mimeType,
          sizeBytes: validated.sizeBytes,
          payerNote: params.payerNote?.trim().slice(0, 300) || null,
          reviewStatus: "PENDING",
        },
      });

      await tx.invoice.update({
        where: { id: inv.id },
        data: { status: "PENDING_VERIFICATION" },
      });

      return created;
    });

    const owner = await db.workspaceMember.findFirst({
      where: { workspaceId: inv.workspaceId, role: "OWNER" },
      include: { user: { select: { email: true } } },
    });
    if (owner?.user.email) {
      await sendTransactionalEmail({
        to: owner.user.email,
        subject: `Bukti transfer masuk: ${inv.invoiceNumber}`,
        text: `Klien ${inv.client.name} telah mengunggah bukti transfer untuk ${inv.invoiceNumber} (${formatIdr(inv.totalIdr)}). Silakan verifikasi di dashboard KapanTransfer.`,
      });
    }

    return {
      proofId: proof.id,
      status: "PENDING_VERIFICATION" as const,
      uploadedAt: proof.createdAt.toISOString(),
    };
  } catch (error) {
    // Orphan blob cleanup if DB transaction fails
    await privateStorage.deleteObject(objectKey).catch(() => {});
    throw error;
  }
}

