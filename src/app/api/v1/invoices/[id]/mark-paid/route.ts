import { requireWorkspaceAccess } from "@/server/auth-guard";
import { markInvoicePaid } from "@/server/domains/invoices";
import { handleApiError } from "@/server/errors";
import { apiOk, getRequestId } from "@/server/http";
import { withIdempotency } from "@/server/idempotency";
import { markPaidSchema } from "@/shared/schemas/domain";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const requestId = getRequestId(request);
  try {
    const ctx = await requireWorkspaceAccess(request, ["OWNER", "FINANCE"]);
    const { id } = await context.params;
    const rawText = await request.text();
    const parsedJson = rawText.trim() ? JSON.parse(rawText) : {};
    const body = markPaidSchema.parse(parsedJson);

    const res = await withIdempotency({
      workspaceId: ctx.workspaceId,
      key: request.headers.get("idempotency-key"),
      payload: { op: "mark_paid", invoiceId: id, ...body },
      execute: async () => ({
        status: 200,
        body: { data: await markInvoicePaid(ctx, id, body) },
      }),
    });

    return apiOk(res.body, {
      status: res.status,
      requestId,
      headers: res.replayed ? { "x-idempotent-replay": "true" } : undefined,
    });
  } catch (error) {
    return handleApiError(error, requestId);
  }
}

