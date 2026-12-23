import { Prisma } from "@prisma/client";
import { sha256Hex } from "./crypto";
import { db } from "./db";
import { AppError } from "./errors";

const IDEMPOTENCY_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours

function stableStringify(value: unknown): string {
  if (value === null || typeof value !== "object") {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map((item) => stableStringify(item)).join(",")}]`;
  }
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj).sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${stableStringify(obj[k])}`).join(",")}}`;
}

export interface IdempotentResult<T> {
  status: number;
  body: T;
  replayed: boolean;
}

/**
 * Execute a critical mutation with PostgreSQL-backed Idempotency-Key + SHA-256 request payload hash.
 * - Identical key + identical payload -> returns stored status & body (replayed: true)
 * - Identical key + different payload -> throws 409 CONFLICT
 */
export async function withIdempotency<T>(params: {
  workspaceId: string;
  key: string | null | undefined;
  payload: unknown;
  execute: () => Promise<{ status: number; body: T }>;
}): Promise<IdempotentResult<T>> {
  const trimmedKey = params.key?.trim();
  if (!trimmedKey) {
    const fresh = await params.execute();
    return { ...fresh, replayed: false };
  }

  if (trimmedKey.length > 128) {
    throw new AppError({
      status: 400,
      code: "BAD_REQUEST",
      message: "Header Idempotency-Key maksimal 128 karakter.",
    });
  }

  const requestHash = sha256Hex(stableStringify(params.payload));
  const now = new Date();

  const existing = await db.idempotencyKey.findUnique({
    where: {
      workspaceId_idempotencyKey: {
        workspaceId: params.workspaceId,
        idempotencyKey: trimmedKey,
      },
    },
  });

  if (existing && existing.expiresAt.getTime() > now.getTime()) {
    if (existing.requestHash !== requestHash) {
      throw new AppError({
        status: 409,
        code: "CONFLICT",
        message: "Idempotency-Key sudah digunakan untuk payload yang berbeda.",
      });
    }
    return {
      status: existing.responseStatus,
      body: existing.responseBody as T,
      replayed: true,
    };
  }

  const result = await params.execute();
  const expiresAt = new Date(now.getTime() + IDEMPOTENCY_TTL_MS);

  try {
    await db.idempotencyKey.upsert({
      where: {
        workspaceId_idempotencyKey: {
          workspaceId: params.workspaceId,
          idempotencyKey: trimmedKey,
        },
      },
      update: {
        requestHash,
        responseStatus: result.status,
        responseBody: result.body as Prisma.InputJsonValue,
        expiresAt,
      },
      create: {
        workspaceId: params.workspaceId,
        idempotencyKey: trimmedKey,
        requestHash,
        responseStatus: result.status,
        responseBody: result.body as Prisma.InputJsonValue,
        expiresAt,
      },
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      const raced = await db.idempotencyKey.findUnique({
        where: {
          workspaceId_idempotencyKey: {
            workspaceId: params.workspaceId,
            idempotencyKey: trimmedKey,
          },
        },
      });
      if (raced) {
        if (raced.requestHash !== requestHash) {
          throw new AppError({
            status: 409,
            code: "CONFLICT",
            message: "Idempotency-Key sudah digunakan untuk payload yang berbeda.",
          });
        }
        return {
          status: raced.responseStatus,
          body: raced.responseBody as T,
          replayed: true,
        };
      }
    }
    throw error;
  }

  return { ...result, replayed: false };
}

