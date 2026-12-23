import { db } from "./db";
import { AppError } from "./errors";

/**
 * Simple fixed-window PostgreSQL rate limiter sharing the `rate_limits` table.
 */
export async function enforceRateLimit(params: {
  key: string;
  limit: number;
  windowMs: number;
}): Promise<void> {
  const nowMs = Date.now();
  const bucketKey = `rl:${params.key}`;

  const exceeded = await db.$transaction(async (tx) => {
    const existing = await tx.rateLimit.findUnique({
      where: { key: bucketKey },
    });

    if (!existing) {
      await tx.rateLimit.create({
        data: {
          id: bucketKey,
          key: bucketKey,
          count: 1,
          lastRequest: BigInt(nowMs),
        },
      });
      return false;
    }

    const elapsed = nowMs - Number(existing.lastRequest);
    if (elapsed >= params.windowMs) {
      await tx.rateLimit.update({
        where: { key: bucketKey },
        data: {
          count: 1,
          lastRequest: BigInt(nowMs),
        },
      });
      return false;
    }

    if (existing.count >= params.limit) {
      return true;
    }

    await tx.rateLimit.update({
      where: { key: bucketKey },
      data: {
        count: { increment: 1 },
      },
    });
    return false;
  });

  if (exceeded) {
    throw new AppError({
      status: 429,
      code: "RATE_LIMITED",
      message: "Terlalu banyak permintaan. Mohon tunggu sebentar sebelum mencoba lagi.",
    });
  }
}

export function getClientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  return request.headers.get("x-real-ip")?.trim() || "unknown";
}

