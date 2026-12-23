import { NextResponse } from "next/server";
import { requireWorkspaceAccess } from "@/server/auth-guard";
import { getClientById, softDeleteClientById, updateClientById } from "@/server/domains/clients";
import { handleApiError } from "@/server/errors";
import { apiOk, getRequestId } from "@/server/http";
import { updateClientSchema } from "@/shared/schemas/domain";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const requestId = getRequestId(request);
  try {
    const ctx = await requireWorkspaceAccess(request, ["OWNER", "FINANCE"]);
    const { id } = await context.params;
    const data = await getClientById(ctx, id);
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
    const body = updateClientSchema.parse(await request.json());
    const data = await updateClientById(ctx, id, body);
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
    await softDeleteClientById(ctx, id);
    return new NextResponse(null, {
      status: 204,
      headers: { "x-request-id": requestId },
    });
  } catch (error) {
    return handleApiError(error, requestId);
  }
}

