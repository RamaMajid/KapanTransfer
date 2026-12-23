import { z } from "zod";
import {
  bankAccountSchema,
  idrAmountSchema,
  indonesianWhatsappSchema,
  planCodeSchema,
  reminderToneSchema,
} from "./common";

// --- Workspace ---

export const updateWorkspaceSchema = z
  .object({
    name: z.string().trim().min(2).max(120).optional(),
    businessWhatsapp: indonesianWhatsappSchema.nullable().optional(),
    timezone: z
      .enum(["Asia/Jakarta", "Asia/Makassar", "Asia/Jayapura"])
      .optional(),
    invoicePrefix: z
      .string()
      .trim()
      .regex(/^[A-Z0-9]{2,8}$/, "Prefix invoice 2-8 huruf kapital/angka")
      .optional(),
    bankAccounts: z.array(bankAccountSchema).max(5).optional(),
    byoGatewayProvider: z.enum(["mayar", "midtrans", "xendit"]).nullable().optional(),
    byoGatewaySecret: z.string().trim().min(8).max(256).nullable().optional(),
    byoWabaToken: z.string().trim().min(16).max(512).nullable().optional(),
  })
  .strict();

export const inviteMemberSchema = z
  .object({
    email: z.string().trim().email("Format email tidak valid").toLowerCase(),
    name: z.string().trim().min(2).max(100),
    role: z.enum(["FINANCE"]).default("FINANCE"),
  })
  .strict();

// --- Clients ---

export const createClientSchema = z
  .object({
    name: z.string().trim().min(2, "Nama klien minimal 2 karakter").max(120),
    companyName: z.string().trim().max(120).nullable().optional(),
    email: z.string().trim().email("Format email tidak valid").toLowerCase().nullable().optional(),
    whatsappNumber: indonesianWhatsappSchema,
    internalNotes: z.string().trim().max(1000).nullable().optional(),
  })
  .strict();

export const updateClientSchema = createClientSchema.partial().strict();

// --- Invoices & Installments (Termin) ---

export const invoiceItemInputSchema = z
  .object({
    description: z.string().trim().min(1, "Deskripsi item wajib diisi").max(300),
    quantity: z.number().positive("Jumlah harus lebih dari 0").max(100_000),
    unitPriceIdr: idrAmountSchema,
  })
  .strict();

export const installmentSplitSchema = z
  .object({
    label: z.string().trim().min(2).max(80),
    amountIdr: idrAmountSchema.refine((v) => v > 0, "Nominal termin harus > 0"),
    dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Format tanggal YYYY-MM-DD"),
  })
  .strict();

export const createInvoiceSchema = z
  .object({
    clientId: z.string().trim().min(1),
    items: z.array(invoiceItemInputSchema).min(1, "Minimal 1 item tagihan").max(50),
    discountIdr: idrAmountSchema.default(0),
    taxIdr: idrAmountSchema.default(0),
    dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Format tanggal YYYY-MM-DD"),
    reminderTone: reminderToneSchema.default("SOPAN"),
    notes: z.string().trim().max(1000).nullable().optional(),
    byoPaymentUrl: z.string().url("URL pembayaran tidak valid").max(500).nullable().optional(),
    sendImmediately: z.boolean().default(false),
    installments: z.array(installmentSplitSchema).min(2).max(12).optional(),
  })
  .strict();

export const updateInvoiceSchema = z
  .object({
    dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    reminderTone: reminderToneSchema.optional(),
    remindersPaused: z.boolean().optional(),
    notes: z.string().trim().max(1000).nullable().optional(),
    byoPaymentUrl: z.string().url().max(500).nullable().optional(),
  })
  .strict();

export const markPaidSchema = z
  .object({
    paymentMethod: z
      .enum(["MANUAL_TRANSFER", "BYO_QRIS", "BYO_VA", "BYO_LINK"])
      .default("MANUAL_TRANSFER"),
    proofId: z.string().trim().min(1).optional(),
  })
  .strict();

export const rejectProofSchema = z
  .object({
    proofId: z.string().trim().min(1),
    reason: z.string().trim().min(3, "Alasan penolakan minimal 3 karakter").max(300),
  })
  .strict();

// --- Reminder Templates ---

export const updateReminderTemplateSchema = z
  .object({
    tone: reminderToneSchema,
    offsetDays: z.number().int().min(-30).max(60),
    subjectTemplate: z.string().trim().min(3).max(200),
    bodyTemplate: z.string().trim().min(10).max(1500),
  })
  .strict();

// --- Billing ---

export const billingCheckoutSchema = z
  .object({
    planCode: planCodeSchema.refine((code) => code !== "FREE", "Pilih paket berbayar untuk checkout"),
    isFoundingMember: z.boolean().default(false),
  })
  .strict();

