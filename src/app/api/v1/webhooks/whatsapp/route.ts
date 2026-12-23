import { NextResponse } from "next/server";
import { timingSafeEqualHex } from "@/server/crypto";
import { processMetaWhatsAppWebhook } from "@/server/domains/billing";
import { handleApiError } from "@/server/errors";
import { apiError, apiOk, getRequestId } from "@/server/http";

export async function GET(request: Request) {
  const requestId = getRequestId(request);
  const url = new URL(request.url);
  const mode = url.searchParams.get("hub.mode");
  const verifyToken = url.searchParams.get("hub.verify_token") ?? "";
  const challenge = url.searchParams.get("hub.challenge") ?? "";
  const expectedToken = process.env.META_WA_WEBHOOK_VERIFY_TOKEN ?? "";

  if (
    mode === "subscribe" &&
    expectedToken.length > 0 &&
    timingSafeEqualHex(verifyToken, expectedToken)
  ) {
    return new NextResponse(challenge, {
      status: 200,
      headers: {
        "content-type": "text/plain",
        "x-request-id": requestId,
      },
    });
  }

  return apiError({
    status: 403,
    code: "FORBIDDEN",
    message: "Verifikasi webhook WhatsApp ditolak.",
    requestId,
  });
}

export async function POST(request: Request) {
  const requestId = getRequestId(request);
  try {
    const rawBody = await request.text();
    const result = await processMetaWhatsAppWebhook({
      rawBody,
      signatureHeader: request.headers.get("x-hub-signature-256"),
    });
    return apiOk({ received: true, ...result }, { status: 200, requestId });
  } catch (error) {
    return handleApiError(error, requestId);
  }
}

