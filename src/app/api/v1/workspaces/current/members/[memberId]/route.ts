import { NextResponse } from "next/server";
import { requireWorkspaceAccess } from "@/server/auth-guard";
import { removeWorkspaceMember } from "@/server/domains/workspace";
import { handleApiError } from "@/server/errors";
import { getRequestId } from "@/server/http";

export async function DELETE(
  request: Request,
  context: { params: Promise<{ memberId: string }> },
) {
  const requestId = getRequestId(request);
  try {
    const ctx = await requireWorkspaceAccess(request, ["OWNER"]);
    const { memberId } = await context.params;
    await removeWorkspaceMember(ctx, memberId);
    return new NextResponse(null, {
      status: 204,
      headers: { "x-request-id": requestId },
    });
  } catch (error) {
    return handleApiError(error, requestId);
  }
}

