import { db } from "@/server/db";
import { apiError, apiOk, getRequestId } from "@/server/http";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const requestId = getRequestId(request);

  try {
    await db.$queryRaw`SELECT 1`;
    const heartbeat = await db.workerHeartbeat.findUnique({
      where: { workerName: "reminder-worker" },
      select: { lastSeenAt: true },
    });

    const workerHeartbeatAgeSec = heartbeat
      ? Math.max(0, Math.floor((Date.now() - heartbeat.lastSeenAt.getTime()) / 1000))
      : null;

    return apiOk(
      {
        status: "ok" as const,
        db: "up" as const,
        worker_heartbeat_age_sec: workerHeartbeatAgeSec,
      },
      { status: 200, requestId },
    );
  } catch {
    return apiError({
      status: 503,
      code: "SERVICE_UNAVAILABLE",
      message: "Layanan database sedang tidak tersedia.",
      requestId,
    });
  }
}

