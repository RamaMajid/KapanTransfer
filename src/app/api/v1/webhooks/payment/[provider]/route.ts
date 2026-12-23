import { processPaymentWebhook } from "@/server/domains/billing";
import { handleApiError } from "@/server/errors";
import { apiOk, getRequestId } from "@/server/http";

export async function POST(
  request: Request,
  context: { params: Promise<{ provider: string }> },
) {
  const requestId = getRequestId(request);
  try {
    const { provider } = await context.params;
    const rawBody = await request.text();
    const result = await processPaymentWebhook({
      providerRaw: provider.toLowerCase(),
      rawBody,
      headers: request.headers,
    });
    return apiOk(result, { status: 200, requestId });
  } catch (error) {
    return handleApiError(error, requestId);
  }
}

