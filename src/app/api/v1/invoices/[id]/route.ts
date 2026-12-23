import { requireWorkspaceAccess } from "@/server/auth-guard";
import { getInvoiceDetail, updateInvoice, voidInvoice } from "@/server/domains/invoices";
import { handleApiError } from "@/server/errors";
import { apiOk, getRequestId } from "@/server/http";
import { updateInvoiceSchema } from "@/shared/schemas/domain";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const requestId = getRequestId(request);
  try {
    const ctx = await requireWorkspaceAccess(request, ["OWNER", "FINANCE"]);
    const { id } = await context.params;
    const data = await getInvoiceDetail(ctx, id);
    return apiOk({ data }, { requestId });
  } catch (error) {
    return handleApiError(error, requestId);
  }
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const requestId = getRequestId(request);
  try {
    const ctx = await requireWorkspaceAccess(request, ["OWNER", "FINANCE"]);
    const { id } = await context.params;
    const body = updateInvoiceSchema.parse(await request.json());
    const data = await updateInvoice(ctx, id, body);
    return apiOk({ data }, { requestId });
  } catch (error) {
    return handleApiError(error, requestId);
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const requestId = getRequestId(request);
  try {
    const ctx = await requireWorkspaceAccess(request, ["OWNER", "FINANCE"]);
    const { id } = await context.params;
    const data = await voidInvoice(ctx, id);
    return apiOk({ data }, { requestId });
  } catch (error) {
    return handleApiError(error, requestId);
  }
}

