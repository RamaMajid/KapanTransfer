import { NextResponse, type NextRequest } from "next/server";

function getAllowedOrigins(): Set<string> {
  const raw = process.env.CORS_ALLOWED_ORIGINS ?? process.env.APP_URL ?? "http://localhost:3000";
  return new Set(
    raw
      .split(",")
      .map((origin) => origin.trim())
      .filter(Boolean),
  );
}

export function proxy(request: NextRequest) {
  const requestId = request.headers.get("x-request-id")?.trim() || crypto.randomUUID();
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-request-id", requestId);

  const isApiRoute = request.nextUrl.pathname.startsWith("/api/v1/");
  const isWebhookRoute = request.nextUrl.pathname.startsWith("/api/v1/webhooks/");
  const origin = request.headers.get("origin");
  const allowedOrigins = getAllowedOrigins();

  // Reject cross-origin browser requests from untrusted origins on /api/v1/* (excluding server-to-server webhooks)
  if (isApiRoute && !isWebhookRoute && origin && !allowedOrigins.has(origin)) {
    return NextResponse.json(
      {
        error: {
          code: "FORBIDDEN",
          message: "Origin tidak diizinkan mengakses endpoint ini.",
          fields: {},
          request_id: requestId,
        },
      },
      {
        status: 403,
        headers: {
          "x-request-id": requestId,
          "x-content-type-options": "nosniff",
        },
      },
    );
  }

  if (request.method === "OPTIONS" && isApiRoute && !isWebhookRoute) {
    const preflight = new NextResponse(null, { status: 204 });
    if (origin && allowedOrigins.has(origin)) {
      preflight.headers.set("access-control-allow-origin", origin);
      preflight.headers.set("access-control-allow-credentials", "true");
      preflight.headers.set("access-control-allow-methods", "GET,POST,PATCH,DELETE,OPTIONS");
      preflight.headers.set(
        "access-control-allow-headers",
        "Content-Type,Authorization,Idempotency-Key,X-Request-Id",
      );
      preflight.headers.set("vary", "Origin");
    }
    preflight.headers.set("x-request-id", requestId);
    return preflight;
  }

  const response = NextResponse.next({
    request: {
      headers: requestHeaders,
    },
  });

  response.headers.set("x-request-id", requestId);
  response.headers.set("x-content-type-options", "nosniff");
  response.headers.set("x-frame-options", "DENY");
  response.headers.set("referrer-policy", "strict-origin-when-cross-origin");
  response.headers.set("permissions-policy", "camera=(), microphone=(), geolocation=()");

  if (isApiRoute && !isWebhookRoute && origin && allowedOrigins.has(origin)) {
    response.headers.set("access-control-allow-origin", origin);
    response.headers.set("access-control-allow-credentials", "true");
    response.headers.set("vary", "Origin");
  }

  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};

