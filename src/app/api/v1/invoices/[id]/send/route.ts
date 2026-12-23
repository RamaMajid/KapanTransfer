import { requireWorkspaceAccess } from "@/server/auth-guard";
import { sendInvoice } from "@/server/domains/invoices";
import { handleApiError } from "@/server/errors";
import { apiOk, getRequestId } from "@/server/http";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const requestId = getRequestId(request);
  try {
    const ctx = await requireWorkspaceAccess(request, ["OWNER", "FINANCE"]);
    const { id } = await context.params;
    const data = await sendInvoice(ctx, id);
    return apiOk({ data, public_url: data.publicUrl }, { requestId });
  } catch (error) {
    return handleApiError(error, requestId);
  }
}

