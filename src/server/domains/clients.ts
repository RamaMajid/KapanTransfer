import type { z } from "zod";
import type { WorkspaceAuthContext } from "@/server/auth-guard";
import { db } from "@/server/db";
import { AppError } from "@/server/errors";
import type { createClientSchema, updateClientSchema } from "@/shared/schemas/domain";

export interface ClientDto {
  id: string;
  name: string;
  companyName: string | null;
  email: string | null;
  whatsappNumber: string;
  internalNotes: string | null;
  createdAt: string;
}

function toClientDto(row: {
  id: string;
  name: string;
  companyName: string | null;
  email: string | null;
  whatsappNumber: string;
  internalNotes: string | null;
  createdAt: Date;
}): ClientDto {
  return {
    id: row.id,
    name: row.name,
    companyName: row.companyName,
    email: row.email,
    whatsappNumber: row.whatsappNumber,
    internalNotes: row.internalNotes,
    createdAt: row.createdAt.toISOString(),
  };
}

export async function listClients(
  ctx: WorkspaceAuthContext,
  params: { cursor?: string; limit: number; q?: string },
) {
  const search = params.q?.trim();
  const rows = await db.client.findMany({
    where: {
      workspaceId: ctx.workspaceId,
      deletedAt: null,
      ...(search
        ? {
            OR: [
              { name: { contains: search, mode: "insensitive" } },
              { companyName: { contains: search, mode: "insensitive" } },
              { email: { contains: search, mode: "insensitive" } },
              { whatsappNumber: { contains: search } },
            ],
          }
        : {}),
    },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: params.limit + 1,
    ...(params.cursor ? { cursor: { id: params.cursor }, skip: 1 } : {}),
  });

  const hasMore = rows.length > params.limit;
  const items = hasMore ? rows.slice(0, params.limit) : rows;
  const nextCursor = hasMore ? items[items.length - 1]?.id ?? null : null;

  return {
    items: items.map(toClientDto),
    nextCursor,
  };
}

export async function createClient(
  ctx: WorkspaceAuthContext,
  input: z.infer<typeof createClientSchema>,
): Promise<ClientDto> {
  const created = await db.client.create({
    data: {
      workspaceId: ctx.workspaceId,
      name: input.name,
      companyName: input.companyName ?? null,
      email: input.email ?? null,
      whatsappNumber: input.whatsappNumber,
      internalNotes: input.internalNotes ?? null,
    },
  });
  return toClientDto(created);
}

export async function getClientById(
  ctx: WorkspaceAuthContext,
  clientId: string,
): Promise<ClientDto> {
  const row = await db.client.findFirst({
    where: { id: clientId, workspaceId: ctx.workspaceId, deletedAt: null },
  });
  if (!row) {
    throw new AppError({
      status: 404,
      code: "NOT_FOUND",
      message: "Klien tidak ditemukan.",
    });
  }
  return toClientDto(row);
}

export async function updateClientById(
  ctx: WorkspaceAuthContext,
  clientId: string,
  input: z.infer<typeof updateClientSchema>,
): Promise<ClientDto> {
  const existing = await db.client.findFirst({
    where: { id: clientId, workspaceId: ctx.workspaceId, deletedAt: null },
    select: { id: true },
  });
  if (!existing) {
    throw new AppError({
      status: 404,
      code: "NOT_FOUND",
      message: "Klien tidak ditemukan.",
    });
  }

  const updated = await db.client.update({
    where: { id: existing.id },
    data: {
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.companyName !== undefined ? { companyName: input.companyName } : {}),
      ...(input.email !== undefined ? { email: input.email } : {}),
      ...(input.whatsappNumber !== undefined ? { whatsappNumber: input.whatsappNumber } : {}),
      ...(input.internalNotes !== undefined ? { internalNotes: input.internalNotes } : {}),
    },
  });
  return toClientDto(updated);
}

export async function softDeleteClientById(
  ctx: WorkspaceAuthContext,
  clientId: string,
): Promise<void> {
  const existing = await db.client.findFirst({
    where: { id: clientId, workspaceId: ctx.workspaceId, deletedAt: null },
    select: { id: true },
  });
  if (!existing) {
    throw new AppError({
      status: 404,
      code: "NOT_FOUND",
      message: "Klien tidak ditemukan.",
    });
  }

  await db.client.update({
    where: { id: existing.id },
    data: { deletedAt: new Date() },
  });
}

