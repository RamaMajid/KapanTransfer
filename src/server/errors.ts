import { Prisma } from "@prisma/client";
import { ZodError } from "zod";
import type { ApiErrorCode } from "@/shared/errors";
import { apiError, zodFieldErrors } from "./http";

export class AppError extends Error {
  readonly status: number;
  readonly code: ApiErrorCode;
  readonly fields: Record<string, string[]>;

  constructor(params: {
    status: number;
    code: ApiErrorCode;
    message: string;
    fields?: Record<string, string[]>;
  }) {
    super(params.message);
    this.name = "AppError";
    this.status = params.status;
    this.code = params.code;
    this.fields = params.fields ?? {};
  }
}

/**
 * Safely map any thrown error into the standard JSON error envelope.
 * Never leaks stack traces, SQL queries, filesystem paths, or secrets.
 */
export function handleApiError(error: unknown, requestId: string) {
  if (error instanceof AppError) {
    return apiError({
      status: error.status,
      code: error.code,
      message: error.message,
      fields: error.fields,
      requestId,
    });
  }

  if (error instanceof ZodError) {
    return apiError({
      status: 422,
      code: "VALIDATION_ERROR",
      message: "Data yang dikirim belum sesuai format.",
      fields: zodFieldErrors(error),
      requestId,
    });
  }

  if (error instanceof SyntaxError) {
    return apiError({
      status: 400,
      code: "BAD_REQUEST",
      message: "Body JSON tidak valid.",
      requestId,
    });
  }

  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    if (error.code === "P2002") {
      return apiError({
        status: 409,
        code: "CONFLICT",
        message: "Data dengan identitas yang sama sudah ada.",
        requestId,
      });
    }
    if (error.code === "P2025") {
      return apiError({
        status: 404,
        code: "NOT_FOUND",
        message: "Data tidak ditemukan.",
        requestId,
      });
    }
  }

  // Log only safe error name/code internally; never return internals to clients
  console.error(`[api:${requestId}] unhandled error:`, error instanceof Error ? error.name : "unknown");

  return apiError({
    status: 500,
    code: "INTERNAL_ERROR",
    message: "Terjadi kesalahan internal. Silakan coba lagi beberapa saat.",
    requestId,
  });
}

