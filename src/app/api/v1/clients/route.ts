import { requireWorkspaceAccess } from "@/server/auth-guard";
import { createClient, listClients } from "@/server/domains/clients";
import { handleApiError } from "@/server/errors";
import { apiOk, getRequestId } from "@/server/http";
import { cursorPaginationSchema } from "@/shared/schemas/common";
import { createClientSchema } from "@/shared/schemas/domain";

export async function GET(request: Request) {
  const requestId = getRequestId(request);
  try {
    const ctx = await requireWorkspaceAccess(request, ["OWNER", "FINANCE"]);
    const url = new URL(request.url);
    const page = cursorPaginationSchema.parse({
      cursor: url.searchParams.get("cursor") ?? undefined,
      limit: url.searchParams.get("limit") ?? undefined,
    });
    const data = await listClients(ctx, {
      cursor: page.cursor,
      limit: page.limit,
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
    const body = createClientSchema.parse(await request.json());
    const data = await createClient(ctx, body);
    return apiOk({ data }, { status: 201, requestId });
  } catch (error) {
    return handleApiError(error, requestId);
  }
}

