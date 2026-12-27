"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef } from "react";
import { isApiErrorEnvelope, type ApiErrorCode } from "@/shared/errors";

export class ApiClientError extends Error {
  readonly status: number;
  readonly code: ApiErrorCode;
  readonly fields: Record<string, string[]>;
  readonly requestId: string;

  constructor(params: {
    status: number;
    code: ApiErrorCode;
    message: string;
    fields?: Record<string, string[]>;
    requestId?: string;
  }) {
    super(params.message);
    this.name = "ApiClientError";
    this.status = params.status;
    this.code = params.code;
    this.fields = params.fields ?? {};
    this.requestId = params.requestId ?? "";
  }
}

export interface ApiRequestOptions {
  method?: "GET" | "POST" | "PATCH" | "DELETE";
  body?: unknown;
  formData?: FormData;
  idempotencyKey?: string;
  signal?: AbortSignal;
  redirectOnUnauthorized?: boolean;
}

function generateIdempotencyKey(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `kt-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export async function apiRequest<T>(
  url: string,
  options: ApiRequestOptions = {},
): Promise<T> {
  const method = options.method ?? "GET";
  const headers = new Headers();
  headers.set("Accept", "application/json");

  let requestBody: BodyInit | undefined;
  if (options.formData) {
    requestBody = options.formData;
  } else if (options.body !== undefined) {
    headers.set("Content-Type", "application/json");
    requestBody = JSON.stringify(options.body);
  }

  if (method === "POST" || method === "PATCH" || method === "DELETE") {
    headers.set("Idempotency-Key", options.idempotencyKey ?? generateIdempotencyKey());
  }

  let response: Response;
  try {
    response = await fetch(url, {
      method,
      headers,
      body: requestBody,
      credentials: "same-origin",
      signal: options.signal,
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") {
      throw err;
    }
    throw new ApiClientError({
      status: 0,
      code: "SERVICE_UNAVAILABLE",
      message: "Koneksi terputus. Periksa jaringan Anda lalu coba lagi.",
    });
  }

  let parsed: unknown = null;
  const contentType = response.headers.get("content-type") ?? "";
  if (contentType.includes("application/json")) {
    try {
      parsed = await response.json();
    } catch {
      parsed = null;
    }
  }

  if (!response.ok) {
    if (isApiErrorEnvelope(parsed)) {
      throw new ApiClientError({
        status: response.status,
        code: parsed.error.code,
        message: parsed.error.message,
        fields: parsed.error.fields,
        requestId: parsed.error.request_id,
      });
    }

    throw new ApiClientError({
      status: response.status,
      code: response.status === 401 ? "UNAUTHORIZED" : "INTERNAL_ERROR",
      message:
        response.status === 401
          ? "Sesi login Anda telah berakhir. Silakan masuk kembali."
          : "Permintaan gagal diproses. Silakan coba lagi.",
    });
  }

  return parsed as T;
}

export function useApiClient() {
  const router = useRouter();
  const controllersRef = useRef<Set<AbortController>>(new Set());

  useEffect(() => {
    const controllers = controllersRef.current;
    return () => {
      for (const ctrl of controllers) {
        ctrl.abort();
      }
      controllers.clear();
    };
  }, []);

  const request = useCallback(
    async <T,>(url: string, options: ApiRequestOptions = {}): Promise<T> => {
      const controller = new AbortController();
      controllersRef.current.add(controller);

      const externalSignal = options.signal;
      const onExternalAbort = () => controller.abort();
      if (externalSignal) {
        if (externalSignal.aborted) {
          controller.abort();
        } else {
          externalSignal.addEventListener("abort", onExternalAbort, { once: true });
        }
      }

      try {
        return await apiRequest<T>(url, { ...options, signal: controller.signal });
      } catch (err) {
        if (
          err instanceof ApiClientError &&
          err.status === 401 &&
          options.redirectOnUnauthorized !== false &&
          typeof window !== "undefined"
        ) {
          const currentPath = `${window.location.pathname}${window.location.search}`;
          if (!currentPath.startsWith("/login") && !currentPath.startsWith("/register")) {
            router.replace(`/login?next=${encodeURIComponent(currentPath)}`);
          }
        }
        throw err;
      } finally {
        if (externalSignal) {
          externalSignal.removeEventListener("abort", onExternalAbort);
        }
        controllersRef.current.delete(controller);
      }
    },
    [router],
  );

  return { request };
}
