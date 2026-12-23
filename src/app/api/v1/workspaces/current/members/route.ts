import { requireWorkspaceAccess } from "@/server/auth-guard";
import { inviteWorkspaceMember, listWorkspaceMembers } from "@/server/domains/workspace";
import { handleApiError } from "@/server/errors";
import { apiOk, getRequestId } from "@/server/http";
import { inviteMemberSchema } from "@/shared/schemas/domain";

export async function GET(request: Request) {
  const requestId = getRequestId(request);
  try {
    const ctx = await requireWorkspaceAccess(request, ["OWNER", "FINANCE"]);
    const items = await listWorkspaceMembers(ctx);
    return apiOk({ data: items }, { requestId });
  } catch (error) {
    return handleApiError(error, requestId);
  }
}

export async function POST(request: Request) {
  const requestId = getRequestId(request);
  try {
    const ctx = await requireWorkspaceAccess(request, ["OWNER"]);
    const body = inviteMemberSchema.parse(await request.json());
    const data = await inviteWorkspaceMember(ctx, body);
    return apiOk({ data }, { status: 201, requestId });
  } catch (error) {
    return handleApiError(error, requestId);
  }
}

