import { db } from "@/server/db";
import { getServerEnv } from "@/server/env";

const WORKER_NAME = "reminder-worker";

export async function recordWorkerHeartbeat(): Promise<void> {
  await db.workerHeartbeat.upsert({
    where: { workerName: WORKER_NAME },
    update: { lastSeenAt: new Date() },
    create: { workerName: WORKER_NAME, lastSeenAt: new Date() },
  });
}

async function runWorkerLoop(): Promise<void> {
  const env = getServerEnv();
  let stopping = false;

  const stop = () => {
    stopping = true;
  };
  process.on("SIGINT", stop);
  process.on("SIGTERM", stop);

  console.log(`[worker] started (interval=${env.WORKER_POLL_INTERVAL_MS}ms)`);

  while (!stopping) {
    try {
      await recordWorkerHeartbeat();
    } catch (error) {
      console.error(
        "[worker] heartbeat cycle failed:",
        error instanceof Error ? error.message : "unknown error",
      );
    }

    if (stopping) {
      break;
    }

    await new Promise((resolve) => setTimeout(resolve, env.WORKER_POLL_INTERVAL_MS));
  }

  await db.$disconnect();
  console.log("[worker] stopped cleanly");
}

if (require.main === module) {
  void runWorkerLoop();
}

