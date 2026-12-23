import { z } from "zod";
import { normalizeWhatsappNumber } from "../format";

export const planCodeSchema = z.enum(["FREE", "STARTER", "PRO", "BUSINESS"]);
export type PlanCode = z.infer<typeof planCodeSchema>;

export const workspaceRoleSchema = z.enum(["OWNER", "FINANCE"]);
export type WorkspaceRole = z.infer<typeof workspaceRoleSchema>;

export const reminderToneSchema = z.enum(["SOPAN", "PROFESIONAL", "TEGAS"]);
export type ReminderTone = z.infer<typeof reminderToneSchema>;

export const idrAmountSchema = z
  .number()
  .int("Nominal IDR harus bilangan bulat tanpa desimal")
  .min(0, "Nominal IDR tidak boleh negatif")
  .max(100_000_000_000, "Nominal melebihi batas maksimum");

export const indonesianWhatsappSchema = z
  .string()
  .trim()
  .min(9, "Nomor WhatsApp terlalu pendek")
  .max(20, "Nomor WhatsApp terlalu panjang")
  .transform((val, ctx) => {
    const normalized = normalizeWhatsappNumber(val);
    if (!normalized) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Format nomor WhatsApp tidak valid (contoh: 081234567890 atau 6281234567890)",
      });
      return z.NEVER;
    }
    return normalized;
  });

export const bankAccountSchema = z
  .object({
    bankName: z.string().trim().min(2).max(60),
    accountNumber: z.string().trim().regex(/^[\d\s-]{6,30}$/, "Nomor rekening hanya boleh berisi angka"),
    accountHolder: z.string().trim().min(2).max(100),
  })
  .strict();

export const cursorPaginationSchema = z.object({
  cursor: z.string().trim().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

