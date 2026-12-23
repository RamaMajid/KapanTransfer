import { NextResponse } from "next/server";
import { generatePublicInvoicePdf } from "@/server/domains/invoices";
import { handleApiError } from "@/server/errors";
import { getRequestId } from "@/server/http";
import { enforceRateLimit, getClientIp } from "@/server/rate-limit";

export async function GET(
  request: Request,
  context: { params: Promise<{ token: string }> },
) {
  const requestId = getRequestId(request);
  try {
    const ip = getClientIp(request);
    await enforceRateLimit({
      key: `pub_pdf:${ip}`,
      limit: 30,
      windowMs: 60_000,
    });
    const { token } = await context.params;
    const pdf = await generatePublicInvoicePdf(token);
    return new NextResponse(new Uint8Array(pdf.buffer), {
      status: 200,
      headers: {
        "content-type": "application/pdf",
        "content-disposition": `inline; filename="${pdf.filename}"`,
        "x-content-type-options": "nosniff",
        "x-request-id": requestId,
      },
    });
  } catch (error) {
    return handleApiError(error, requestId);
  }
}

