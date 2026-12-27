import type { PlanEntitlements } from "@/shared/plans";
import type { PlanCode, ReminderTone, WorkspaceRole } from "@/shared/schemas/common";

export interface BankAccountDto {
  bankName: string;
  accountNumber: string;
  accountHolder: string;
}

export interface WorkspaceDto {
  id: string;
  name: string;
  slug: string;
  businessWhatsapp: string | null;
  timezone: string;
  invoicePrefix: string;
  bankAccounts: BankAccountDto[];
  byoGatewayProvider: "mayar" | "midtrans" | "xendit" | null;
  hasByoGatewayCredentials: boolean;
  hasByoWabaCredentials: boolean;
  planCode: PlanCode;
  role: WorkspaceRole;
}

export interface WorkspaceMemberDto {
  id: string;
  userId: string;
  name: string;
  email: string;
  role: WorkspaceRole;
  invitedAt: string;
  joinedAt: string | null;
}

export interface ClientDto {
  id: string;
  name: string;
  companyName: string | null;
  email: string | null;
  whatsappNumber: string;
  internalNotes: string | null;
  createdAt: string;
}

export interface InvoiceSummaryDto {
  id: string;
  invoiceNumber: string;
  parentGroupId: string | null;
  installmentLabel: string | null;
  status: "DRAFT" | "SENT" | "PENDING_VERIFICATION" | "OVERDUE" | "PAID" | "VOID";
  currency: string;
  subtotalIdr: number;
  discountIdr: number;
  taxIdr: number;
  totalIdr: number;
  dueDate: string;
  issuedAt: string | null;
  paidAt: string | null;
  paymentMethod: string | null;
  reminderTone: ReminderTone;
  remindersPaused: boolean;
  client: {
    id: string;
    name: string;
    companyName: string | null;
    whatsappNumber: string;
  };
  createdAt: string;
  publicUrl?: string;
}

export interface InvoiceListResponseDto {
  summary: {
    pendingTotalIdr: number;
    pendingCount: number;
    overdueTotalIdr: number;
    overdueCount: number;
    paidThisMonthTotalIdr: number;
    paidThisMonthCount: number;
  };
  items: InvoiceSummaryDto[];
  nextCursor: string | null;
}

export interface InvoiceDetailDto extends InvoiceSummaryDto {
  notes: string | null;
  byoPaymentUrl: string | null;
  publicUrl: string;
  whatsappOneClickUrl: string;
  whatsappPreviewText: string;
  items: Array<{
    id: string;
    sortOrder: number;
    description: string;
    quantity: number;
    unitPriceIdr: number;
    lineTotalIdr: number;
  }>;
  reminders: Array<{
    id: string;
    channel: string;
    offsetDays: number;
    scheduledAt: string;
    status: string;
    sentAt: string | null;
  }>;
  paymentProofs: Array<{
    id: string;
    mimeType: string;
    sizeBytes: number;
    payerNote: string | null;
    reviewStatus: "PENDING" | "APPROVED" | "REJECTED";
    rejectionReason: string | null;
    createdAt: string;
  }>;
}

export interface BillingSummaryDto {
  planCode: PlanCode;
  entitlements: PlanEntitlements;
  subscription: {
    status: string;
    isFoundingMember: boolean;
    currentPeriodStart: string | null;
    currentPeriodEnd: string | null;
  } | null;
  usage: {
    periodYm: string;
    activeInvoicesCount: number;
    waMessagesSent: number;
    emailMessagesSent: number;
  };
  foundingMemberSlotsRemaining: number;
}

export interface PublicInvoiceDto {
  invoiceNumber: string;
  installmentLabel: string | null;
  status: "SENT" | "PENDING_VERIFICATION" | "OVERDUE" | "PAID" | "VOID";
  currency: string;
  subtotalIdr: number;
  discountIdr: number;
  taxIdr: number;
  totalIdr: number;
  dueDate: string;
  paidAt: string | null;
  notes: string | null;
  byoPaymentUrl: string | null;
  workspace: {
    name: string;
    timezone: string;
    bankAccounts: BankAccountDto[];
    hasWatermark: boolean;
  };
  client: {
    name: string;
    companyName: string | null;
  };
  items: Array<{
    description: string;
    quantity: number;
    unitPriceIdr: number;
    lineTotalIdr: number;
  }>;
  latestProof: {
    reviewStatus: "PENDING" | "APPROVED" | "REJECTED";
    rejectionReason: string | null;
    createdAt: string;
  } | null;
}
