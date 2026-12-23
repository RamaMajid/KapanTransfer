import crypto from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { WorkspaceAuthContext } from "@/server/auth-guard";
import { db } from "@/server/db";
import { processPaymentWebhook } from "@/server/domains/billing";
import { createClient } from "@/server/domains/clients";
import { createInvoices } from "@/server/domains/invoices";
import { withIdempotency } from "@/server/idempotency";
import { PLAN_ENTITLEMENTS } from "@/shared/plans";
import { claimPendingReminderJobs } from "@/worker/jobs";

describe("Phase 1 Isolated Concurrency & Race-Condition Suites (Real PostgreSQL 16)", () => {
  const workspaceIds: string[] = [];
  const userIds: string[] = [];

  async function seedWorkspace(planCode: "FREE" | "PRO" = "FREE") {
    const tag = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const user = await db.user.create({
      data: { name: "Race Owner", email: `race-${tag}@test.local`, emailVerified: true },
    });
    const ws = await db.workspace.create({
      data: {
        name: `Race Studio ${tag}`,
        slug: `race-studio-${tag}`,
        members: { create: { userId: user.id, role: "OWNER", joinedAt: new Date() } },
        subscription: { create: { planCode, status: "ACTIVE" } },
      },
    });
    workspaceIds.push(ws.id);
    userIds.push(user.id);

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
    const client = await createClient(ctx, {
      name: "Klien Race",
      email: "race-client@test.local",
      whatsappNumber: "6281255556666",
    });
    return { ctx, ws, client };
  }

  beforeAll(async () => {
    await db.$connect();
  });

  afterAll(async () => {
    await db.idempotencyKey.deleteMany({ where: { workspaceId: { in: workspaceIds } } });
    await db.workspace.deleteMany({ where: { id: { in: workspaceIds } } });
    await db.user.deleteMany({ where: { id: { in: userIds } } });
    await db.$disconnect();
  });

  it("Race 1: 5 parallel duplicate payment webhooks execute state transition exactly once", async () => {
    const { ctx, client } = await seedWorkspace("PRO");
    const [inv] = await createInvoices(ctx, {
      clientId: client.id,
      items: [{ description: "Jasa Race", quantity: 1, unitPriceIdr: 1_000_000 }],
      discountIdr: 0,
      taxIdr: 0,
      dueDate: "2026-12-30",
      reminderTone: "SOPAN",
      sendImmediately: true,
    });

    const secret = process.env.PAYMENT_WEBHOOK_SECRET ?? "dev-payment-webhook-secret";
    const rawBody = JSON.stringify({
      event_id: `evt-race-${Date.now()}`,
      data: {
        reference_id: `inv_${inv!.id}`,
        status: "PAID",
        amount: 1_000_000,
        payment_method: "QRIS",
      },
    });
    const sig = crypto.createHmac("sha256", secret).update(rawBody).digest("hex");

    const results = await Promise.all(
      Array.from({ length: 5 }, () =>
        processPaymentWebhook({
          providerRaw: "mayar",
          rawBody,
          headers: new Headers({ "x-mayar-signature": sig }),
        }),
      ),
    );

    const freshExecutions = results.filter((r) => !r.duplicate);
    const duplicates = results.filter((r) => r.duplicate);
    expect(freshExecutions).toHaveLength(1);
    expect(duplicates).toHaveLength(4);

    const updated = await db.invoice.findUniqueOrThrow({ where: { id: inv!.id } });
    expect(updated.status).toBe("PAID");
    expect(updated.paymentMethod).toBe("BYO_QRIS");
  });

  it("Race 2: 2 parallel workers claiming 1 due reminder job via FOR UPDATE SKIP LOCKED claim it exactly once", async () => {
    const { ctx, ws, client } = await seedWorkspace("PRO");
    const [inv] = await createInvoices(ctx, {
      clientId: client.id,
      items: [{ description: "Worker Lock Test", quantity: 1, unitPriceIdr: 750_000 }],
      discountIdr: 0,
      taxIdr: 0,
      dueDate: "2027-02-01",
      reminderTone: "SOPAN",
      sendImmediately: true,
    });

    // Clear auto jobs and insert 1 single due job right now
    await db.reminderJob.deleteMany({ where: { invoiceId: inv!.id } });
    const dueJob = await db.reminderJob.create({
      data: {
        workspaceId: ws.id,
        invoiceId: inv!.id,
        channel: "EMAIL",
        offsetDays: 0,
        scheduledAt: new Date(Date.now() - 5000),
        status: "PENDING",
        idempotencyKey: `race-lock:${inv!.id}`,
      },
    });

    const [worker1, worker2] = await Promise.all([
      claimPendingReminderJobs(10),
      claimPendingReminderJobs(10),
    ]);

    const combined = [...worker1, ...worker2].filter((id) => id === dueJob.id);
    expect(combined).toHaveLength(1);
  });

  it("Race 3: 3 parallel FREE invoice creations when 1 slot remains allow exactly 1 success", async () => {
    const { ctx, client } = await seedWorkspace("FREE");

    // Pre-fill 2 of 3 active monthly slots
    for (let i = 0; i < 2; i++) {
      await createInvoices(ctx, {
        clientId: client.id,
        items: [{ description: `Existing ${i}`, quantity: 1, unitPriceIdr: 100_000 }],
        discountIdr: 0,
        taxIdr: 0,
        dueDate: "2026-12-30",
        reminderTone: "SOPAN",
        sendImmediately: true,
      });
    }

    const settled = await Promise.allSettled(
      Array.from({ length: 3 }, (_, idx) =>
        createInvoices(ctx, {
          clientId: client.id,
          items: [{ description: `Parallel ${idx}`, quantity: 1, unitPriceIdr: 100_000 }],
          discountIdr: 0,
          taxIdr: 0,
          dueDate: "2026-12-30",
          reminderTone: "SOPAN",
          sendImmediately: true,
        }),
      ),
    );

    const fulfilled = settled.filter((s) => s.status === "fulfilled");
    const rejected = settled.filter((s) => s.status === "rejected");
    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(2);
  });

  it("Race 4: Idempotency-Key replays identical payload and rejects mismatched payload with 409", async () => {
    const { ctx } = await seedWorkspace("FREE");
    const key = `idem-race-${Date.now()}`;
    let execCount = 0;

    const first = await withIdempotency({
      workspaceId: ctx.workspaceId,
      key,
      payload: { amount: 500_000 },
      execute: async () => {
        execCount++;
        return { status: 201, body: { ok: true, id: "created-1" } };
      },
    });
    expect(first.replayed).toBe(false);
    expect(execCount).toBe(1);

    const replay = await withIdempotency({
      workspaceId: ctx.workspaceId,
      key,
      payload: { amount: 500_000 },
      execute: async () => {
        execCount++;
        return { status: 201, body: { ok: true, id: "should-not-run" } };
      },
    });
    expect(replay.replayed).toBe(true);
    expect(replay.body.id).toBe("created-1");
    expect(execCount).toBe(1);

    await expect(
      withIdempotency({
        workspaceId: ctx.workspaceId,
        key,
        payload: { amount: 999_000 },
        execute: async () => ({ status: 201, body: { ok: true } }),
      }),
    ).rejects.toThrow(/payload yang berbeda/i);
  });
});

