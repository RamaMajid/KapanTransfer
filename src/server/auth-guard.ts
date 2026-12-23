import type { PlanCode, WorkspaceRole } from "@prisma/client";
import { PLAN_ENTITLEMENTS, type PlanEntitlements } from "@/shared/plans";
import { DEFAULT_REMINDER_PRESETS } from "@/shared/reminder-presets";
import { auth } from "./auth";
import { db } from "./db";
import { AppError } from "./errors";

export interface WorkspaceAuthContext {
  userId: string;
  userEmail: string;
  userName: string;
  isPlatformAdmin: boolean;
  workspaceId: string;
  workspaceName: string;
  workspaceTimezone: string;
  role: WorkspaceRole;
  planCode: PlanCode;
  entitlements: PlanEntitlements;
}

function slugifyWorkspace(seed: string): string {
  const base = seed
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 32);
  const suffix = Math.random().toString(36).slice(2, 7);
  return `${base || "workspace"}-${suffix}`;
}

/**
 * Ensure a newly signed-up user always has an active default FREE workspace + Indonesian reminder presets.
 */
export async function ensureDefaultWorkspaceForUser(user: {
  id: string;
  name: string;
}): Promise<string> {
  const existing = await db.workspaceMember.findFirst({
    where: {
      userId: user.id,
      workspace: { deletedAt: null },
    },
    select: { workspaceId: true },
    orderBy: { createdAt: "asc" },
  });

  if (existing) {
    return existing.workspaceId;
  }

  const created = await db.$transaction(async (tx) => {
    const ws = await tx.workspace.create({
      data: {
        name: user.name || "Usaha Saya",
        slug: slugifyWorkspace(user.name || "usaha"),
        members: {
          create: {
            userId: user.id,
            role: "OWNER",
            joinedAt: new Date(),
          },
        },
        subscription: {
          create: {
            planCode: "FREE",
            status: "ACTIVE",
          },
        },
        reminderTemplates: {
          createMany: {
            data: DEFAULT_REMINDER_PRESETS.map((p) => ({
              tone: p.tone,
              offsetDays: p.offsetDays,
              subjectTemplate: p.subjectTemplate,
              bodyTemplate: p.bodyTemplate,
            })),
          },
        },
      },
      select: { id: true },
    });
    return ws.id;
  });

  return created;
}

/**
 * Server-side authorization guard for all protected workspace endpoints.
 * Never trusts client-supplied role or plan flags.
 */
export async function requireWorkspaceAccess(
  request: Request,
  allowedRoles: readonly WorkspaceRole[] = ["OWNER", "FINANCE"],
): Promise<WorkspaceAuthContext> {
  const sessionResult = await auth.api.getSession({
    headers: request.headers,
  });

  if (!sessionResult?.user) {
    throw new AppError({
      status: 401,
      code: "UNAUTHORIZED",
      message: "Sesi login diperlukan untuk mengakses sumber daya ini.",
    });
  }

  const user = await db.user.findUnique({
    where: { id: sessionResult.user.id },
    select: { id: true, email: true, name: true, isPlatformAdmin: true },
  });

  if (!user) {
    throw new AppError({
      status: 401,
      code: "UNAUTHORIZED",
      message: "Akun tidak ditemukan.",
    });
  }

  const requestedWorkspaceId = request.headers.get("x-workspace-id")?.trim();

  let membership = await db.workspaceMember.findFirst({
    where: {
      userId: user.id,
      ...(requestedWorkspaceId ? { workspaceId: requestedWorkspaceId } : {}),
      workspace: { deletedAt: null },
    },
    include: {
      workspace: {
        include: { subscription: true },
      },
    },
    orderBy: { createdAt: "asc" },
  });

  if (!membership && !requestedWorkspaceId) {
    const defaultWorkspaceId = await ensureDefaultWorkspaceForUser(user);
    membership = await db.workspaceMember.findFirst({
      where: {
        userId: user.id,
        workspaceId: defaultWorkspaceId,
        workspace: { deletedAt: null },
      },
      include: {
        workspace: {
          include: { subscription: true },
        },
      },
    });
  }

  if (!membership) {
    throw new AppError({
      status: 403,
      code: "FORBIDDEN",
      message: "Anda tidak memiliki akses ke workspace ini.",
    });
  }

  if (membership.workspace.isSuspended) {
    throw new AppError({
      status: 403,
      code: "FORBIDDEN",
      message: "Workspace sedang ditangguhkan. Hubungi dukungan KapanTransfer.",
    });
  }

  if (!allowedRoles.includes(membership.role)) {
    throw new AppError({
      status: 403,
      code: "FORBIDDEN",
      message: "Peran Anda tidak diizinkan melakukan aksi ini.",
    });
  }

  const sub = membership.workspace.subscription;
  const isPaidActive =
    sub &&
    sub.planCode !== "FREE" &&
    sub.status === "ACTIVE" &&
    (!sub.currentPeriodEnd || sub.currentPeriodEnd.getTime() > Date.now());
  const effectivePlan: PlanCode = isPaidActive ? sub.planCode : "FREE";

  return {
    userId: user.id,
    userEmail: user.email,
    userName: user.name,
    isPlatformAdmin: user.isPlatformAdmin,
    workspaceId: membership.workspaceId,
    workspaceName: membership.workspace.name,
    workspaceTimezone: membership.workspace.timezone,
    role: membership.role,
    planCode: effectivePlan,
    entitlements: PLAN_ENTITLEMENTS[effectivePlan],
  };
}

