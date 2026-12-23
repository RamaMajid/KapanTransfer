import { describe, expect, it } from "vitest";
import { isApiErrorEnvelope } from "@/shared/errors";
import { formatDateId, formatIdr, normalizeWhatsappNumber } from "@/shared/format";
import { PLAN_ENTITLEMENTS } from "@/shared/plans";
import {
  buildWhatsAppOneClickUrl,
  DEFAULT_REMINDER_PRESETS,
  renderReminderTemplate,
} from "@/shared/reminder-presets";
import { idrAmountSchema, indonesianWhatsappSchema } from "@/shared/schemas/common";
import {
  decryptSecret,
  encryptSecret,
  generateHighEntropyToken,
  sha256Hex,
} from "@/server/crypto";
import { getServerEnv } from "@/server/env";
import { apiError } from "@/server/http";

describe("shared formatting and schemas", () => {
  it("formats integer IDR without decimals", () => {
    expect(formatIdr(0)).toBe("Rp 0");
    expect(formatIdr(1_500_000)).toBe("Rp 1.500.000");
    expect(formatIdr(BigInt(249_000))).toBe("Rp 249.000");
  });

  it("formats Indonesian dates in Asia/Jakarta timezone", () => {
    expect(formatDateId("2026-12-23T12:00:00.000Z")).toBe("23 Desember 2026");
  });

  it("normalizes Indonesian WhatsApp numbers into E.164 digits", () => {
    expect(normalizeWhatsappNumber("0812-3456-7890")).toBe("6281234567890");
    expect(normalizeWhatsappNumber("+62 812 3456 7890")).toBe("6281234567890");
    expect(normalizeWhatsappNumber("81234567890")).toBe("6281234567890");
    expect(normalizeWhatsappNumber("abc")).toBeNull();
    expect(normalizeWhatsappNumber("12345")).toBeNull();
  });

  it("rejects negative or decimal IDR amounts and invalid WhatsApp inputs", () => {
    expect(idrAmountSchema.safeParse(-1).success).toBe(false);
    expect(idrAmountSchema.safeParse(1500.5).success).toBe(false);
    expect(idrAmountSchema.safeParse(79_000).success).toBe(true);

    const waOk = indonesianWhatsappSchema.safeParse("081234567890");
    expect(waOk.success).toBe(true);
    if (waOk.success) {
      expect(waOk.data).toBe("6281234567890");
    }
    expect(indonesianWhatsappSchema.safeParse("0812").success).toBe(false);
  });

  it("renders Indonesian reminder templates and 1-click WA links cleanly", () => {
    expect(DEFAULT_REMINDER_PRESETS).toHaveLength(12);
    const sopanH3 = DEFAULT_REMINDER_PRESETS.find(
      (p) => p.tone === "SOPAN" && p.offsetDays === -3,
    );
    expect(sopanH3).toBeDefined();

    const msg = renderReminderTemplate(sopanH3!.bodyTemplate, {
      client_name: "Budi",
      invoice_number: "KT-2026-0001",
      amount_idr: "Rp 2.500.000",
      due_date: "30 Desember 2026",
      invoice_url: "https://kapantransfer.id/i/abc",
      workspace_name: "Studio Raka",
    });

    expect(msg).toContain("Budi");
    expect(msg).toContain("KT-2026-0001");
    expect(msg).toContain("Rp 2.500.000");

    const waUrl = buildWhatsAppOneClickUrl("6281234567890", msg);
    expect(waUrl.startsWith("https://wa.me/6281234567890?text=")).toBe(true);
  });

  it("matches locked pricing plan entitlements", () => {
    expect(PLAN_ENTITLEMENTS.FREE.maxActiveInvoicesPerMonth).toBe(3);
    expect(PLAN_ENTITLEMENTS.STARTER.monthlyPriceIdr).toBe(79_000);
    expect(PLAN_ENTITLEMENTS.PRO.maxWaCloudMessagesPerMonth).toBe(150);
    expect(PLAN_ENTITLEMENTS.BUSINESS.maxWorkspaceMembers).toBe(5);
  });
});

describe("server security primitives & error envelope", () => {
  const testHexKey = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";

  it("encrypts and decrypts workspace credentials with AES-256-GCM", () => {
    const raw = JSON.stringify({ serverKey: "SB-Mid-server-secret" });
    const enc = encryptSecret(raw, testHexKey);
    expect(enc.startsWith("v1:")).toBe(true);
    expect(enc).not.toContain("SB-Mid-server-secret");
    expect(decryptSecret(enc, testHexKey)).toBe(raw);
  });

  it("generates high-entropy tokens and deterministic SHA-256 hashes", () => {
    const t1 = generateHighEntropyToken(32);
    const t2 = generateHighEntropyToken(32);
    expect(t1).not.toBe(t2);
    expect(t1.length).toBeGreaterThanOrEqual(40);
    expect(sha256Hex(t1)).toHaveLength(64);
  });

  it("fails fast on weak BETTER_AUTH_SECRET or invalid APP_ENCRYPTION_KEY", () => {
    expect(() =>
      getServerEnv({
        NODE_ENV: "test",
        DATABASE_URL: "postgresql://localhost:5432/test",
        BETTER_AUTH_SECRET: "too-short",
        APP_ENCRYPTION_KEY: testHexKey,
      }),
    ).toThrow(/BETTER_AUTH_SECRET/);

    expect(() =>
      getServerEnv({
        NODE_ENV: "test",
        DATABASE_URL: "postgresql://localhost:5432/test",
        BETTER_AUTH_SECRET: "a".repeat(32),
        APP_ENCRYPTION_KEY: "not-hex",
      }),
    ).toThrow(/APP_ENCRYPTION_KEY/);
  });

  it("returns the exact standard JSON error envelope", async () => {
    const res = apiError({
      status: 422,
      code: "VALIDATION_ERROR",
      message: "Data tidak valid.",
      fields: { whatsapp: ["Format nomor WhatsApp tidak valid"] },
      requestId: "req-test-123",
    });

    expect(res.status).toBe(422);
    expect(res.headers.get("x-request-id")).toBe("req-test-123");
    const json = await res.json();
    expect(isApiErrorEnvelope(json)).toBe(true);
    expect(json).toEqual({
      error: {
        code: "VALIDATION_ERROR",
        message: "Data tidak valid.",
        fields: { whatsapp: ["Format nomor WhatsApp tidak valid"] },
        request_id: "req-test-123",
      },
    });
  });
});

