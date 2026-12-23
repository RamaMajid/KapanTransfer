import crypto from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { WorkspaceAuthContext } from "@/server/auth-guard";
import { db } from "@/server/db";
import {
  createBillingCheckout,
  processMetaWhatsAppWebhook,
  processPaymentWebhook,
} from "@/server/domains/billing";
import { createClient, getClientById, listClients } from "@/server/domains/clients";
import {
  createInvoices,
  exportInvoicesCsv,
  generatePublicInvoicePdf,
  getInvoiceDetail,
  getPaymentProofSignedUrl,
  getPublicInvoiceByToken,
  markInvoicePaid,
  rejectInvoiceProof,
  uploadPublicPaymentProof,
} from "@/server/domains/invoices";
import {
  inviteWorkspaceMember,
  softDeleteCurrentWorkspace,
  updateCurrentWorkspace,
} from "@/server/domains/workspace";
import {
  clearCapturedTestEmails,
  getCapturedTestEmails,
} from "@/server/providers/email";
import { privateStorage } from "@/server/storage";
import { PLAN_ENTITLEMENTS } from "@/shared/plans";
import {
  runReminderDispatchCycle,
  runRetentionPurge,
  sweepOverdueInvoices,
} from "@/worker/jobs";

const VALID_JPEG = Buffer.from([
  0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0x01, 0x00,
]);

async function createTestUserAndWorkspace(tag: string, planCode: "FREE" | "PRO" | "BUSINESS" = "FREE") {
  const suffix = `${tag}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const user = await db.user.create({
    data: {
      name: `Owner ${tag}`,
      email: `owner-${suffix}@test.local`,
      emailVerified: true,
    },
  });
  const ws = await db.workspace.create({
    data: {
      name: `Studio ${tag}`,
      slug: `studio-${suffix}`,
      bankAccountsJson: [
        { bankName: "BCA", accountNumber: "8888123456", accountHolder: `Studio ${tag}` },
      ],
      members: {
        create: { userId: user.id, role: "OWNER", joinedAt: new Date() },
      },
      subscription: {
        create: {
          planCode,
          status: "ACTIVE",
          currentPeriodStart: planCode === "FREE" ? null : new Date(),
          currentPeriodEnd:
            planCode === "FREE" ? null : new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
        },
      },
    },
  });

  const ctx: WorkspaceAuthContext = {
    userId: user.id,
    userEmail: user.email,
    userName: user.name,
    isPlatformAdmin: false,
    workspaceId: ws.id,
    workspaceName: ws.name,
    workspaceTimezone: ws.timezone,
    role: "OWNER",
    planCode,
    entitlements: PLAN_ENTITLEMENTS[planCode],
  };

  return { user, ws, ctx };
}

describe("Phase 1 Backend Domains Integration (Real PostgreSQL 16)", () => {
  const createdWorkspaceIds: string[] = [];
  const createdUserIds: string[] = [];

  beforeAll(async () => {
    await db.$connect();
    clearCapturedTestEmails();
    privateStorage.clearLocalStore();
  });

  afterAll(async () => {
    await db.billingTransaction.deleteMany({ where: { workspaceId: { in: createdWorkspaceIds } } });
    await db.workspace.deleteMany({ where: { id: { in: createdWorkspaceIds } } });
    await db.user.deleteMany({ where: { id: { in: createdUserIds } } });
    await db.$disconnect();
  });

  it("enforces anti-IDOR isolation and FINANCE vs OWNER RBAC boundaries (AC-01)", async () => {
    const a = await createTestUserAndWorkspace("A", "BUSINESS");
    const b = await createTestUserAndWorkspace("B", "FREE");
    createdWorkspaceIds.push(a.ws.id, b.ws.id);
    createdUserIds.push(a.user.id, b.user.id);

    const clientB = await createClient(b.ctx, {
      name: "Klien Rahasia B",
      whatsappNumber: "6281211112222",
      internalNotes: "Catatan internal B tidak boleh bocor",
    });

    // Owner A must NOT read Workspace B's client
    await expect(getClientById(a.ctx, clientB.id)).rejects.toThrow(/tidak ditemukan/i);

    // BUSINESS workspace can invite FINANCE member; FINANCE cannot edit workspace settings or checkout
    const invited = await inviteWorkspaceMember(a.ctx, {
      email: `finance-${Date.now()}@test.local`,
      name: "Staf Finance A",
      role: "FINANCE",
    });
    createdUserIds.push(invited.userId);

    const financeCtx: WorkspaceAuthContext = {
      ...a.ctx,
      userId: invited.userId,
      userEmail: invited.email,
      userName: invited.name,
      role: "FINANCE",
    };

    // FINANCE can list clients, but is forbidden from workspace settings and billing checkout
    const clients = await listClients(financeCtx, { limit: 10 });
    expect(clients.items).toHaveLength(0);

    await expect(
      updateCurrentWorkspace(financeCtx, { name: "Hijacked" }),
    ).rejects.toThrow(/Hanya pemilik workspace/i);

    await expect(
      createBillingCheckout(financeCtx, { planCode: "PRO", isFoundingMember: false }),
    ).rejects.toThrow(/Hanya Owner/i);
  });

  it("enforces FREE 3 active invoice limit, termin split, and PRO CSV export (AC-02)", async () => {
    const free = await createTestUserAndWorkspace("FreeCap", "FREE");
    createdWorkspaceIds.push(free.ws.id);
    createdUserIds.push(free.user.id);

    const client = await createClient(free.ctx, {
      name: "=FORMULA_INJECT_CLIENT",
      email: "klien@contoh.id",
      whatsappNumber: "6281233334444",
    });

    // Create 2-installment (termin DP + Pelunasan) invoice immediately -> uses 2 of 3 active slots
    const terminInvoices = await createInvoices(free.ctx, {
      clientId: client.id,
      items: [{ description: "Website Company Profile", quantity: 1, unitPriceIdr: 4_000_000 }],
      discountIdr: 0,
      taxIdr: 0,
      dueDate: "2026-12-30",
      reminderTone: "SOPAN",
      sendImmediately: true,
      installments: [
        { label: "Termin 1 (DP 50%)", amountIdr: 2_000_000, dueDate: "2026-12-26" },
        { label: "Termin 2 (Pelunasan 50%)", amountIdr: 2_000_000, dueDate: "2027-01-10" },
      ],
    });
    expect(terminInvoices).toHaveLength(2);
    expect(terminInvoices[0]!.parentGroupId).toBeTruthy();
    expect(terminInvoices[0]!.parentGroupId).toBe(terminInvoices[1]!.parentGroupId);

    // 3rd active invoice succeeds
    const third = await createInvoices(free.ctx, {
      clientId: client.id,
      items: [{ description: "Maintenance", quantity: 1, unitPriceIdr: 500_000 }],
      discountIdr: 0,
      taxIdr: 0,
      dueDate: "2026-12-31",
      reminderTone: "PROFESIONAL",
      sendImmediately: true,
    });
    expect(third).toHaveLength(1);

    // 4th active invoice on FREE must fail with 403 PLAN_LIMIT_REACHED
    await expect(
      createInvoices(free.ctx, {
        clientId: client.id,
        items: [{ description: "Over Quota", quantity: 1, unitPriceIdr: 250_000 }],
        discountIdr: 0,
        taxIdr: 0,
        dueDate: "2026-12-31",
        reminderTone: "SOPAN",
        sendImmediately: true,
      }),
    ).rejects.toThrow(/Batas 3 invoice aktif/);

    // FREE cannot export CSV
    await expect(exportInvoicesCsv(free.ctx)).rejects.toThrow(/mulai paket Pro/);

    // Upgrade via signed Founding Member payment webhook -> unlocks PRO & CSV export
    const checkout = await createBillingCheckout(free.ctx, {
      planCode: "PRO",
      isFoundingMember: true,
    });
    expect(checkout.amountIdr).toBe(99_000);

    const webhookSecret = process.env.PAYMENT_WEBHOOK_SECRET ?? "dev-payment-webhook-secret";
    const rawWebhook = JSON.stringify({
      event_id: `evt-fm-${Date.now()}`,
      data: {
        reference_id: checkout.providerRef,
        status: "PAID",
        amount: 99_000,
        payment_method: "QRIS",
      },
    });
    const sig = crypto.createHmac("sha256", webhookSecret).update(rawWebhook).digest("hex");

    const webhookRes = await processPaymentWebhook({
      providerRaw: checkout.providerRef.startsWith("sub_") ? (process.env.SUBSCRIPTION_PAYMENT_PROVIDER ?? "mayar") : "mayar",
      rawBody: rawWebhook,
      headers: new Headers({ "x-mayar-signature": sig }),
    });
    expect(webhookRes.action).toBe("subscription_activated");

    const proCtx: WorkspaceAuthContext = {
      ...free.ctx,
      planCode: "PRO",
      entitlements: PLAN_ENTITLEMENTS.PRO,
    };
    const csv = await exportInvoicesCsv(proCtx);
    expect(csv).toContain("No Invoice");
    // Formula injection neutralized with leading apostrophe
    expect(csv).toContain("'=FORMULA_INJECT_CLIENT");
  });

  it("handles public invoice /i/[token], magic-byte proof upload, reject, mark-paid reminder cancellation, worker dispatch, and 30-day retention (AC-03, AC-05)", async () => {
    const pro = await createTestUserAndWorkspace("Lifecycle", "PRO");
    createdWorkspaceIds.push(pro.ws.id);
    createdUserIds.push(pro.user.id);

    const client = await createClient(pro.ctx, {
      name: "Rina Klien",
      email: "rina@client.id",
      whatsappNumber: "6281299990000",
      internalNotes: "RAHASIA_INTERNAL_JANGAN_BOCOR",
    });

    // Invoice with past due date so sweepOverdueInvoices + immediate worker dispatch can be tested
    const [inv] = await createInvoices(pro.ctx, {
      clientId: client.id,
      items: [{ description: "Branding Kit", quantity: 1, unitPriceIdr: 3_500_000 }],
      discountIdr: 0,
      taxIdr: 0,
      dueDate: "2026-12-20",
      reminderTone: "TEGAS",
      sendImmediately: true,
    });
    expect(inv).toBeDefined();

    // Extract raw token from publicUrl
    const rawToken = inv!.publicUrl.split("/i/")[1]!;
    const pub = await getPublicInvoiceByToken(rawToken);
    expect(pub.invoiceNumber).toBe(inv!.invoiceNumber);
    expect(JSON.stringify(pub)).not.toContain("RAHASIA_INTERNAL_JANGAN_BOCOR");

    const pdf = await generatePublicInvoicePdf(rawToken);
    expect(pdf.buffer.subarray(0, 5).toString("ascii")).toBe("%PDF-");

    // Overdue sweep transitions past-due SENT -> OVERDUE
    const overdueCount = await sweepOverdueInvoices(new Date("2026-12-23T12:00:00.000Z"));
    expect(overdueCount).toBeGreaterThanOrEqual(1);

    // Worker dispatches due reminder jobs (including WA_CLOUD_API on PRO -> increments waMessagesSent)
    const dispatchStats = await runReminderDispatchCycle(10);
    expect(dispatchStats.claimed).toBeGreaterThanOrEqual(1);
    expect(dispatchStats.sent).toBeGreaterThanOrEqual(1);

    // Verify Meta WA webhook updates reminder status to READ
    const sentWaJob = await db.reminderJob.findFirst({
      where: { invoiceId: inv!.id, channel: "WA_CLOUD_API", status: "SENT" },
    });
    expect(sentWaJob?.providerMessageId).toBeTruthy();

    process.env.META_WA_APP_SECRET = "test-meta-secret";
    const metaPayload = JSON.stringify({
      entry: [
        {
          changes: [
            { value: { statuses: [{ id: sentWaJob!.providerMessageId, status: "read" }] } },
          ],
        },
      ],
    });
    const metaSig = `sha256=${crypto.createHmac("sha256", "test-meta-secret").update(metaPayload).digest("hex")}`;
    const metaRes = await processMetaWhatsAppWebhook({
      rawBody: metaPayload,
      signatureHeader: metaSig,
    });
    expect(metaRes.updated).toBe(1);

    // Reject spoofed executable upload
    await expect(
      uploadPublicPaymentProof({
        rawToken,
        fileBuffer: Buffer.from("MZ\x90\x00not-an-image-at-all"),
      }),
    ).rejects.toThrow(/Format file tidak didukung/);

    // Upload valid JPEG proof -> PENDING_VERIFICATION
    const proofAck = await uploadPublicPaymentProof({
      rawToken,
      fileBuffer: VALID_JPEG,
      payerNote: "Sudah transfer via BCA",
    });
    expect(proofAck.status).toBe("PENDING_VERIFICATION");
    expect(getCapturedTestEmails().some((m) => m.subject.includes(inv!.invoiceNumber))).toBe(true);

    // Owner fetches short-lived signed URL (<= 300s)
    const signed = await getPaymentProofSignedUrl(pro.ctx, inv!.id, proofAck.proofId);
    expect(signed.expiresInSec).toBeLessThanOrEqual(300);
    expect(signed.url).toContain("sig=");

    // Reject proof returns invoice back to OVERDUE, then re-upload & markPaid cancels all PENDING reminders
    const rejected = await rejectInvoiceProof(pro.ctx, inv!.id, {
      proofId: proofAck.proofId,
      reason: "Nominal transfer kurang Rp 100.000",
    });
    expect(rejected.status).toBe("OVERDUE");

    const proofAck2 = await uploadPublicPaymentProof({
      rawToken,
      fileBuffer: VALID_JPEG,
      payerNote: "Sudah dilunasi penuh",
    });

    const paid = await markInvoicePaid(pro.ctx, inv!.id, {
      paymentMethod: "MANUAL_TRANSFER",
      proofId: proofAck2.proofId,
    });
    expect(paid.status).toBe("PAID");

    const detail = await getInvoiceDetail(pro.ctx, inv!.id);
    const remainingPending = detail.reminders.filter((r) => r.status === "PENDING");
    expect(remainingPending).toHaveLength(0);

    // Test 30-day retention purge: create a billing transaction, soft-delete workspace & backdate 31 days
    const btx = await db.billingTransaction.create({
      data: {
        workspaceId: pro.ws.id,
        planCode: "PRO",
        amountIdr: BigInt(149_000),
        provider: "mayar",
        providerRef: `sub_audit_${Date.now()}`,
        status: "PAID",
        paidAt: new Date(),
      },
    });
    await softDeleteCurrentWorkspace(pro.ctx);
    await db.workspace.update({
      where: { id: pro.ws.id },
      data: { deletedAt: new Date(Date.now() - 31 * 24 * 60 * 60 * 1000) },
    });

    const purgeResult = await runRetentionPurge();
    expect(purgeResult.workspacesPurged).toBeGreaterThanOrEqual(1);

    // Operational workspace & proofs are hard-deleted, while billing_transactions audit row persists!
    expect(await db.workspace.findUnique({ where: { id: pro.ws.id } })).toBeNull();
    expect(await db.billingTransaction.findUnique({ where: { id: btx.id } })).not.toBeNull();
  });
});

