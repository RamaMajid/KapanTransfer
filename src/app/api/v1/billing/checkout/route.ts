import { requireWorkspaceAccess } from "@/server/auth-guard";
import { createBillingCheckout } from "@/server/domains/billing";
import { handleApiError } from "@/server/errors";
import { apiOk, getRequestId } from "@/server/http";
import { withIdempotency } from "@/server/idempotency";
import { billingCheckoutSchema } from "@/shared/schemas/domain";

export async function POST(request: Request) {
  const requestId = getRequestId(request);
  try {
    const ctx = await requireWorkspaceAccess(request, ["OWNER"]);
    const body = billingCheckoutSchema.parse(await request.json());

    const res = await withIdempotency({
      workspaceId: ctx.workspaceId,
      key: request.headers.get("idempotency-key"),
      payload: { op: "billing_checkout", ...body },
      execute: async () => ({
        status: 201,
        body: { data: await createBillingCheckout(ctx, body) },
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

