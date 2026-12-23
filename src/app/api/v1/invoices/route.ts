import type { InvoiceStatus } from "@prisma/client";
import { requireWorkspaceAccess } from "@/server/auth-guard";
import { createInvoices, listInvoices } from "@/server/domains/invoices";
import { handleApiError } from "@/server/errors";
import { apiOk, getRequestId } from "@/server/http";
import { withIdempotency } from "@/server/idempotency";
import { cursorPaginationSchema } from "@/shared/schemas/common";
import { createInvoiceSchema } from "@/shared/schemas/domain";

const VALID_STATUSES = new Set<string>([
  "DRAFT",
  "SENT",
  "PENDING_VERIFICATION",
  "OVERDUE",
  "PAID",
  "VOID",
]);

export async function GET(request: Request) {
  const requestId = getRequestId(request);
  try {
    const ctx = await requireWorkspaceAccess(request, ["OWNER", "FINANCE"]);
    const url = new URL(request.url);
    const page = cursorPaginationSchema.parse({
      cursor: url.searchParams.get("cursor") ?? undefined,
      limit: url.searchParams.get("limit") ?? undefined,
    });
    const rawStatus = url.searchParams.get("status")?.toUpperCase();
    const status = rawStatus && VALID_STATUSES.has(rawStatus)
      ? (rawStatus as InvoiceStatus)
      : undefined;

    const data = await listInvoices(ctx, {
      cursor: page.cursor,
      limit: page.limit,
      status,
      q: url.searchParams.get("q") ?? undefined,
    });
    return apiOk({ data }, { requestId });
  } catch (error) {
    return handleApiError(error, requestId);
  }
}

export async function POST(request: Request) {
  const requestId = getRequestId(request);
  try {
    const ctx = await requireWorkspaceAccess(request, ["OWNER", "FINANCE"]);
    const body = createInvoiceSchema.parse(await request.json());

    const res = await withIdempotency({
      workspaceId: ctx.workspaceId,
      key: request.headers.get("idempotency-key"),
      payload: { op: "create_invoices", ...body },
      execute: async () => {
        const created = await createInvoices(ctx, body);
        return {
          status: 201,
          body: {
            data: created.length === 1 ? created[0] : created,
            items: created,
          },
        };
      },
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

