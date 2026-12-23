import { requireWorkspaceAccess } from "@/server/auth-guard";
import { getPaymentProofSignedUrl } from "@/server/domains/invoices";
import { handleApiError } from "@/server/errors";
import { apiOk, getRequestId } from "@/server/http";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string; proofId: string }> },
) {
  const requestId = getRequestId(request);
  try {
    const ctx = await requireWorkspaceAccess(request, ["OWNER", "FINANCE"]);
    const { id, proofId } = await context.params;
    const signed = await getPaymentProofSignedUrl(ctx, id, proofId);
    return apiOk(
      { url: signed.url, expires_in_sec: signed.expiresInSec },
      { requestId },
    );
  } catch (error) {
    return handleApiError(error, requestId);
  }
}

