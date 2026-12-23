import { getPublicInvoiceByToken } from "@/server/domains/invoices";
import { handleApiError } from "@/server/errors";
import { apiOk, getRequestId } from "@/server/http";
import { enforceRateLimit, getClientIp } from "@/server/rate-limit";

export async function GET(
  request: Request,
  context: { params: Promise<{ token: string }> },
) {
  const requestId = getRequestId(request);
  try {
    const ip = getClientIp(request);
    await enforceRateLimit({
      key: `pub_inv:${ip}`,
      limit: 60,
      windowMs: 60_000,
    });
    const { token } = await context.params;
    const data = await getPublicInvoiceByToken(token);
    return apiOk({ data }, { requestId });
  } catch (error) {
    return handleApiError(error, requestId);
  }
}

