import { requireWorkspaceAccess } from "@/server/auth-guard";
import { rejectInvoiceProof } from "@/server/domains/invoices";
import { handleApiError } from "@/server/errors";
import { apiOk, getRequestId } from "@/server/http";
import { rejectProofSchema } from "@/shared/schemas/domain";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const requestId = getRequestId(request);
  try {
    const ctx = await requireWorkspaceAccess(request, ["OWNER", "FINANCE"]);
    const { id } = await context.params;
    const body = rejectProofSchema.parse(await request.json());
    const data = await rejectInvoiceProof(ctx, id, body);
    return apiOk({ data }, { requestId });
  } catch (error) {
    return handleApiError(error, requestId);
  }
}

