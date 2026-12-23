import type { PlanCode } from "./schemas/common";

export interface PlanEntitlements {
  code: PlanCode;
  displayName: string;
  monthlyPriceIdr: number;
  maxActiveInvoicesPerMonth: number;
  maxWaCloudMessagesPerMonth: number;
  maxWorkspaceMembers: number;
  hasWatermark: boolean;
  canExportCsv: boolean;
  canUseByoGateway: boolean;
  canUseByoWaba: boolean;
}

export const PLAN_ENTITLEMENTS: Record<PlanCode, PlanEntitlements> = {
  FREE: {
    code: "FREE",
    displayName: "Gratis",
    monthlyPriceIdr: 0,
    maxActiveInvoicesPerMonth: 3,
    maxWaCloudMessagesPerMonth: 0,
    maxWorkspaceMembers: 1,
    hasWatermark: true,
    canExportCsv: false,
    canUseByoGateway: false,
    canUseByoWaba: false,
  },
  STARTER: {
    code: "STARTER",
    displayName: "Starter",
    monthlyPriceIdr: 79_000,
    maxActiveInvoicesPerMonth: 25,
    maxWaCloudMessagesPerMonth: 0,
    maxWorkspaceMembers: 1,
    hasWatermark: false,
    canExportCsv: false,
    canUseByoGateway: false,
    canUseByoWaba: false,
  },
  PRO: {
    code: "PRO",
    displayName: "Pro",
    monthlyPriceIdr: 149_000,
    maxActiveInvoicesPerMonth: 100,
    maxWaCloudMessagesPerMonth: 150,
    maxWorkspaceMembers: 1,
    hasWatermark: false,
    canExportCsv: true,
    canUseByoGateway: true,
    canUseByoWaba: false,
  },
  BUSINESS: {
    code: "BUSINESS",
    displayName: "Bisnis",
    monthlyPriceIdr: 249_000,
    maxActiveInvoicesPerMonth: 500,
    maxWaCloudMessagesPerMonth: 400,
    maxWorkspaceMembers: 5,
    hasWatermark: false,
    canExportCsv: true,
    canUseByoGateway: true,
    canUseByoWaba: true,
  },
};

export const FOUNDING_MEMBER_OFFER = {
  priceIdr: 99_000,
  durationMonths: 3,
  planCode: "PRO" as const,
  maxSlots: 10,
} as const;

