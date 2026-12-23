import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { GET as getHealth } from "@/app/api/v1/health/route";
import { db } from "@/server/db";
import { recordWorkerHeartbeat } from "@/worker/index";

describe("Phase 0A real PostgreSQL 16 integration", () => {
  const testSlug = `test-ws-${Date.now()}`;

  beforeAll(async () => {
    await db.$connect();
  });

  afterAll(async () => {
    await db.workspace.deleteMany({ where: { slug: testSlug } });
    await db.$disconnect();
  });

  it("returns 200 ok from GET /api/v1/health with live PostgreSQL and worker heartbeat", async () => {
    await recordWorkerHeartbeat();

    const req = new Request("http://localhost:3000/api/v1/health", {
      headers: { "x-request-id": "req-health-001" },
    });
    const res = await getHealth(req);
    expect(res.status).toBe(200);
    expect(res.headers.get("x-request-id")).toBe("req-health-001");

    const body = (await res.json()) as {
      status: string;
      db: string;
      worker_heartbeat_age_sec: number | null;
    };
    expect(body.status).toBe("ok");
    expect(body.db).toBe("up");
    expect(typeof body.worker_heartbeat_age_sec).toBe("number");
    expect(body.worker_heartbeat_age_sec).toBeLessThan(10);
  });

  it("enforces partial unique active workspace slug and non-negative monthly usage CHECK", async () => {
    const ws1 = await db.workspace.create({
      data: {
        name: "Agensi Pertama",
        slug: testSlug,
        subscription: {
          create: { planCode: "FREE", status: "ACTIVE" },
        },
      },
    });

    // Duplicate active slug must fail via PostgreSQL partial unique index
    await expect(
      db.workspace.create({
        data: {
          name: "Agensi Duplikat",
          slug: testSlug,
        },
      }),
    ).rejects.toThrow();

    // Soft-deleting ws1 allows slug reuse while preserving tombstone
    await db.workspace.update({
      where: { id: ws1.id },
      data: { deletedAt: new Date(), purgeStatus: "PENDING_PURGE" },
    });

    const ws2 = await db.workspace.create({
      data: {
        name: "Agensi Baru",
        slug: testSlug,
      },
    });
    expect(ws2.slug).toBe(testSlug);

    // Negative usage counter must fail via PostgreSQL CHECK constraint
    await expect(
      db.workspaceMonthlyUsage.create({
        data: {
          workspaceId: ws2.id,
          periodYm: "2026-12",
          activeInvoicesCount: -1,
        },
      }),
    ).rejects.toThrow();
  });
});

