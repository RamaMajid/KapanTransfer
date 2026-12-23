import type { Prisma } from "@prisma/client";
import type { z } from "zod";
import type { WorkspaceAuthContext } from "@/server/auth-guard";
import { encryptSecret } from "@/server/crypto";
import { db } from "@/server/db";
import { getServerEnv } from "@/server/env";
import { AppError } from "@/server/errors";
import type { inviteMemberSchema, updateWorkspaceSchema } from "@/shared/schemas/domain";

export interface WorkspaceDto {
  id: string;
  name: string;
  slug: string;
  businessWhatsapp: string | null;
  timezone: string;
  invoicePrefix: string;
  bankAccounts: unknown;
  byoGatewayProvider: string | null;
  hasByoGatewayCredentials: boolean;
  hasByoWabaCredentials: boolean;
  planCode: string;
  role: string;
}

export async function getCurrentWorkspace(ctx: WorkspaceAuthContext): Promise<WorkspaceDto> {
  const ws = await db.workspace.findFirst({
    where: { id: ctx.workspaceId, deletedAt: null },
  });
  if (!ws) {
    throw new AppError({
      status: 404,
      code: "NOT_FOUND",
      message: "Workspace tidak ditemukan.",
    });
  }

  return {
    id: ws.id,
    name: ws.name,
    slug: ws.slug,
    businessWhatsapp: ws.businessWhatsapp,
    timezone: ws.timezone,
    invoicePrefix: ws.invoicePrefix,
    bankAccounts: ws.bankAccountsJson,
    byoGatewayProvider: ws.byoGatewayProvider,
    hasByoGatewayCredentials: Boolean(ws.byoGatewayCredentialsEnc),
    hasByoWabaCredentials: Boolean(ws.byoWabaCredentialsEnc),
    planCode: ctx.planCode,
    role: ctx.role,
  };
}

export async function updateCurrentWorkspace(
  ctx: WorkspaceAuthContext,
  input: z.infer<typeof updateWorkspaceSchema>,
): Promise<WorkspaceDto> {
  if (ctx.role !== "OWNER") {
    throw new AppError({
      status: 403,
      code: "FORBIDDEN",
      message: "Hanya pemilik workspace yang dapat mengubah pengaturan usaha.",
    });
  }

  if ((input.byoGatewayProvider || input.byoGatewaySecret) && !ctx.entitlements.canUseByoGateway) {
    throw new AppError({
      status: 403,
      code: "PLAN_UPGRADE_REQUIRED",
      message: "Integrasi BYO-Gateway QRIS/VA tersedia mulai paket Pro.",
    });
  }

  if (input.byoWabaToken && !ctx.entitlements.canUseByoWaba) {
    throw new AppError({
      status: 403,
      code: "PLAN_UPGRADE_REQUIRED",
      message: "Integrasi BYO-WABA hanya tersedia pada paket Bisnis.",
    });
  }

  const env = getServerEnv();
  const updateData: Prisma.WorkspaceUpdateInput = {};

  if (input.name !== undefined) updateData.name = input.name;
  if (input.businessWhatsapp !== undefined) updateData.businessWhatsapp = input.businessWhatsapp;
  if (input.timezone !== undefined) updateData.timezone = input.timezone;
  if (input.invoicePrefix !== undefined) updateData.invoicePrefix = input.invoicePrefix;
  if (input.bankAccounts !== undefined) {
    updateData.bankAccountsJson = input.bankAccounts as unknown as Prisma.InputJsonValue;
  }
  if (input.byoGatewayProvider !== undefined) {
    updateData.byoGatewayProvider = input.byoGatewayProvider;
  }
  if (input.byoGatewaySecret !== undefined) {
    updateData.byoGatewayCredentialsEnc = input.byoGatewaySecret
      ? encryptSecret(input.byoGatewaySecret, env.APP_ENCRYPTION_KEY)
      : null;
  }
  if (input.byoWabaToken !== undefined) {
    updateData.byoWabaCredentialsEnc = input.byoWabaToken
      ? encryptSecret(input.byoWabaToken, env.APP_ENCRYPTION_KEY)
      : null;
  }

  await db.workspace.update({
    where: { id: ctx.workspaceId },
    data: updateData,
  });

  return getCurrentWorkspace(ctx);
}

export async function listWorkspaceMembers(ctx: WorkspaceAuthContext) {
  const members = await db.workspaceMember.findMany({
    where: { workspaceId: ctx.workspaceId },
    include: {
      user: { select: { id: true, name: true, email: true } },
    },
    orderBy: { createdAt: "asc" },
  });

  return members.map((m) => ({
    id: m.id,
    userId: m.userId,
    name: m.user.name,
    email: m.user.email,
    role: m.role,
    invitedAt: m.invitedAt.toISOString(),
    joinedAt: m.joinedAt?.toISOString() ?? null,
  }));
}

export async function inviteWorkspaceMember(
  ctx: WorkspaceAuthContext,
  input: z.infer<typeof inviteMemberSchema>,
) {
  if (ctx.role !== "OWNER") {
    throw new AppError({
      status: 403,
      code: "FORBIDDEN",
      message: "Hanya Owner yang dapat mengundang anggota tim.",
    });
  }

  if (ctx.entitlements.maxWorkspaceMembers <= 1) {
    throw new AppError({
      status: 403,
      code: "PLAN_UPGRADE_REQUIRED",
      message: "Kolaborasi anggota Finance/Staff tersedia khusus pada paket Bisnis (maks 5 anggota).",
    });
  }

  return db.$transaction(async (tx) => {
    const currentCount = await tx.workspaceMember.count({
      where: { workspaceId: ctx.workspaceId },
    });

    if (currentCount >= ctx.entitlements.maxWorkspaceMembers) {
      throw new AppError({
        status: 403,
        code: "PLAN_LIMIT_REACHED",
        message: `Batas maksimal ${ctx.entitlements.maxWorkspaceMembers} anggota workspace telah tercapai.`,
      });
    }

    let targetUser = await tx.user.findUnique({
      where: { email: input.email },
      select: { id: true, name: true, email: true },
    });

    if (!targetUser) {
      targetUser = await tx.user.create({
        data: {
          email: input.email,
          name: input.name,
          emailVerified: false,
        },
        select: { id: true, name: true, email: true },
      });
    }

    const existingMember = await tx.workspaceMember.findUnique({
      where: {
        workspaceId_userId: {
          workspaceId: ctx.workspaceId,
          userId: targetUser.id,
        },
      },
    });

    if (existingMember) {
      throw new AppError({
        status: 409,
        code: "CONFLICT",
        message: "Pengguna ini sudah menjadi anggota workspace.",
      });
    }

    const created = await tx.workspaceMember.create({
      data: {
        workspaceId: ctx.workspaceId,
        userId: targetUser.id,
        role: input.role,
      },
    });

    return {
      id: created.id,
      userId: targetUser.id,
      name: targetUser.name,
      email: targetUser.email,
      role: created.role,
      invitedAt: created.invitedAt.toISOString(),
    };
  });
}

export async function removeWorkspaceMember(
  ctx: WorkspaceAuthContext,
  memberId: string,
): Promise<void> {
  if (ctx.role !== "OWNER") {
    throw new AppError({
      status: 403,
      code: "FORBIDDEN",
      message: "Hanya Owner yang dapat menghapus anggota tim.",
    });
  }

  const member = await db.workspaceMember.findFirst({
    where: { id: memberId, workspaceId: ctx.workspaceId },
  });

  if (!member) {
    throw new AppError({
      status: 404,
      code: "NOT_FOUND",
      message: "Anggota tidak ditemukan.",
    });
  }

  if (member.role === "OWNER") {
    throw new AppError({
      status: 409,
      code: "CONFLICT",
      message: "Pemilik utama workspace tidak dapat dihapus.",
    });
  }

  await db.workspaceMember.delete({ where: { id: member.id } });
}

export async function softDeleteCurrentWorkspace(ctx: WorkspaceAuthContext): Promise<void> {
  if (ctx.role !== "OWNER") {
    throw new AppError({
      status: 403,
      code: "FORBIDDEN",
      message: "Hanya Owner yang dapat menghapus workspace.",
    });
  }

  await db.$transaction(async (tx) => {
    await tx.reminderJob.updateMany({
      where: { workspaceId: ctx.workspaceId, status: "PENDING" },
      data: { status: "CANCELLED" },
    });

    await tx.workspace.update({
      where: { id: ctx.workspaceId },
      data: {
        deletedAt: new Date(),
        purgeStatus: "PENDING_PURGE",
      },
    });
  });
}

