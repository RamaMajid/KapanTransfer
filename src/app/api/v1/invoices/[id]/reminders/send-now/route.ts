import { requireWorkspaceAccess } from "@/server/auth-guard";
import { triggerManualReminderNow } from "@/server/domains/invoices";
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
    const data = await triggerManualReminderNow(ctx, id);
    return apiOk({ data }, { status: 202, requestId });
  } catch (error) {
    return handleApiError(error, requestId);
  }
}

