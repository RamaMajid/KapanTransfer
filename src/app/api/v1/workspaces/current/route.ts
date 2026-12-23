import { requireWorkspaceAccess } from "@/server/auth-guard";
import {
  getCurrentWorkspace,
  softDeleteCurrentWorkspace,
  updateCurrentWorkspace,
} from "@/server/domains/workspace";
import { handleApiError } from "@/server/errors";
import { apiOk, getRequestId } from "@/server/http";
import { updateWorkspaceSchema } from "@/shared/schemas/domain";

export async function GET(request: Request) {
  const requestId = getRequestId(request);
  try {
    const ctx = await requireWorkspaceAccess(request, ["OWNER", "FINANCE"]);
    const data = await getCurrentWorkspace(ctx);
    return apiOk({ data }, { requestId });
  } catch (error) {
    return handleApiError(error, requestId);
  }
}

export async function PATCH(request: Request) {
  const requestId = getRequestId(request);
  try {
    const ctx = await requireWorkspaceAccess(request, ["OWNER"]);
    const body = updateWorkspaceSchema.parse(await request.json());
    const data = await updateCurrentWorkspace(ctx, body);
    return apiOk({ data }, { requestId });
  } catch (error) {
    return handleApiError(error, requestId);
  }
}

export async function DELETE(request: Request) {
  const requestId = getRequestId(request);
  try {
    const ctx = await requireWorkspaceAccess(request, ["OWNER"]);
    await softDeleteCurrentWorkspace(ctx);
    return apiOk({ deleted: true, retentionDays: 30 }, { requestId });
  } catch (error) {
    return handleApiError(error, requestId);
  }
}

