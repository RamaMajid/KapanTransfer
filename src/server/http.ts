import { NextResponse } from "next/server";
import type { ZodError } from "zod";
import type { ApiErrorCode, ApiErrorEnvelope } from "@/shared/errors";

export function getRequestId(request?: Request): string {
  const headerId = request?.headers.get("x-request-id")?.trim();
  return headerId && headerId.length <= 128 ? headerId : crypto.randomUUID();
}

export function apiOk<T>(
  payload: T,
  options?: { status?: number; requestId?: string; headers?: HeadersInit },
): NextResponse<T> {
  const headers = new Headers(options?.headers);
  if (options?.requestId) {
    headers.set("x-request-id", options.requestId);
  }
  headers.set("x-content-type-options", "nosniff");
  return NextResponse.json(payload, {
    status: options?.status ?? 200,
    headers,
  });
}

export function apiError(params: {
  status: number;
  code: ApiErrorCode;
  message: string;
  fields?: Record<string, string[]>;
  requestId: string;
}): NextResponse<ApiErrorEnvelope> {
  const body: ApiErrorEnvelope = {
    error: {
      code: params.code,
      message: params.message,
      fields: params.fields ?? {},
      request_id: params.requestId,
    },
  };

  return NextResponse.json(body, {
    status: params.status,
    headers: {
      "x-request-id": params.requestId,
      "x-content-type-options": "nosniff",
    },
  });
}

export function zodFieldErrors(error: ZodError): Record<string, string[]> {
  const fields: Record<string, string[]> = {};
  for (const issue of error.issues) {
    const key = issue.path.length > 0 ? issue.path.join(".") : "_root";
    const list = fields[key] ?? [];
    list.push(issue.message);
    fields[key] = list;
  }
  return fields;
}

