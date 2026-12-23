import { requireWorkspaceAccess } from "@/server/auth-guard";
import { getBillingSummary } from "@/server/domains/billing";
import { handleApiError } from "@/server/errors";
import { apiOk, getRequestId } from "@/server/http";

export async function GET(request: Request) {
  const requestId = getRequestId(request);
  try {
    const ctx = await requireWorkspaceAccess(request, ["OWNER"]);
    const data = await getBillingSummary(ctx);
    return apiOk({ data }, { requestId });
  } catch (error) {
    return handleApiError(error, requestId);
  }
}

