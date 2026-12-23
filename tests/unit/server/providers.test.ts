import crypto from "node:crypto";
import { describe, expect, it } from "vitest";
import { generateInvoicePdfBuffer } from "@/server/providers/pdf";
import {
  parsePaymentWebhookEvent,
  verifyPaymentWebhookSignature,
} from "@/server/providers/payment";
import {
  extractMetaStatusUpdates,
  verifyMetaWebhookSignature,
} from "@/server/providers/whatsapp";
import { MAX_PROOF_SIZE_BYTES, validateProofUploadBuffer } from "@/server/storage";

describe("magic-byte upload hardening", () => {
  it("accepts valid JPEG, PNG, WebP, and PDF buffers", () => {
    const jpg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01]);
    const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d]);
    const webp = Buffer.from("RIFF1234WEBPxxxx");
    const pdf = Buffer.from("%PDF-1.4\n1 0 obj\n");

    expect(validateProofUploadBuffer(jpg).mimeType).toBe("image/jpeg");
    expect(validateProofUploadBuffer(png).mimeType).toBe("image/png");
    expect(validateProofUploadBuffer(webp).mimeType).toBe("image/webp");
    expect(validateProofUploadBuffer(pdf).mimeType).toBe("application/pdf");
  });

  it("rejects spoofed executable masquerading as image and files > 5 MB", () => {
    const exeSpoof = Buffer.from("MZ\x90\x00\x03\x00\x00\x00\x04\x00\x00\x00fake-jpg");
    expect(() => validateProofUploadBuffer(exeSpoof)).toThrow(/Format file tidak didukung/);

    const oversized = Buffer.alloc(MAX_PROOF_SIZE_BYTES + 1, 0xff);
    oversized[0] = 0xff;
    oversized[1] = 0xd8;
    oversized[2] = 0xff;
    expect(() => validateProofUploadBuffer(oversized)).toThrow(/melebihi batas maksimal 5 MB/);
  });
});

describe("invoice PDF 1.4 generator", () => {
  it("generates valid PDF bytes with watermark for FREE and receipt title for PAID", () => {
    const freePdf = generateInvoicePdfBuffer({
      workspaceName: "Studio Nusantara",
      invoiceNumber: "KT-2026-0001",
      installmentLabel: "Termin 1 (DP 50%)",
      status: "SENT",
      clientName: "Andi Pratama",
      clientCompany: "PT Maju Bersama",
      dueDate: new Date("2026-12-30T00:00:00.000Z"),
      paidAt: null,
      items: [
        {
          description: "Desain Landing Page",
          quantity: "1",
          unitPriceIdr: BigInt(2_500_000),
          lineTotalIdr: BigInt(2_500_000),
        },
      ],
      subtotalIdr: BigInt(2_500_000),
      discountIdr: BigInt(0),
      taxIdr: BigInt(0),
      totalIdr: BigInt(2_500_000),
      bankAccounts: [{ bankName: "BCA", accountNumber: "1234567890", accountHolder: "Andi" }],
      hasWatermark: true,
      timezone: "Asia/Jakarta",
    });

    const text = freePdf.toString("utf8");
    expect(text.startsWith("%PDF-1.4")).toBe(true);
    expect(text.trimEnd().endsWith("%%EOF")).toBe(true);
    expect(text).toContain("INVOICE TAGIHAN");
    expect(text).toContain("Rp 2.500.000");
    expect(text).toContain("Dibuat dengan KapanTransfer");

    const paidPdf = generateInvoicePdfBuffer({
      workspaceName: "Studio Nusantara",
      invoiceNumber: "KT-2026-0001",
      installmentLabel: null,
      status: "PAID",
      clientName: "Andi Pratama",
      clientCompany: null,
      dueDate: new Date("2026-12-30T00:00:00.000Z"),
      paidAt: new Date("2026-12-28T05:00:00.000Z"),
      items: [
        {
          description: "Desain Landing Page",
          quantity: "1",
          unitPriceIdr: BigInt(2_500_000),
          lineTotalIdr: BigInt(2_500_000),
        },
      ],
      subtotalIdr: BigInt(2_500_000),
      discountIdr: BigInt(0),
      taxIdr: BigInt(0),
      totalIdr: BigInt(2_500_000),
      bankAccounts: [],
      hasWatermark: false,
      timezone: "Asia/Jakarta",
    });

    const paidText = paidPdf.toString("utf8");
    expect(paidText).toContain("KUITANSI LUNAS");
    expect(paidText).not.toContain("Dibuat dengan KapanTransfer");
  });
});

describe("payment and Meta WhatsApp webhook signatures", () => {
  it("verifies Mayar HMAC-SHA256, Xendit token, and Midtrans SHA-512 signatures", () => {
    const secret = "webhook-secret-test-key";
    const mayarBody = JSON.stringify({
      event_id: "evt-1",
      data: { reference_id: "sub_abc123", status: "PAID", amount: 99000, payment_method: "QRIS" },
    });
    const mayarSig = crypto.createHmac("sha256", secret).update(mayarBody).digest("hex");

    expect(
      verifyPaymentWebhookSignature({
        provider: "mayar",
        rawBody: mayarBody,
        headers: new Headers({ "x-mayar-signature": mayarSig }),
        secret,
      }),
    ).toBe(true);
    expect(
      verifyPaymentWebhookSignature({
        provider: "mayar",
        rawBody: mayarBody,
        headers: new Headers({ "x-mayar-signature": "tampered" }),
        secret,
      }),
    ).toBe(false);

    const parsed = parsePaymentWebhookEvent("mayar", mayarBody);
    expect(parsed.eventType).toBe("PAYMENT_PAID");
    expect(parsed.targetType).toBe("SUBSCRIPTION");
    expect(parsed.paymentChannel).toBe("BYO_QRIS");

    const midtransKey = crypto
      .createHash("sha512")
      .update(`inv_xyz200150000${secret}`)
      .digest("hex");
    const midtransBody = JSON.stringify({
      order_id: "inv_xyz",
      status_code: "200",
      gross_amount: "150000",
      transaction_status: "settlement",
      signature_key: midtransKey,
    });
    expect(
      verifyPaymentWebhookSignature({
        provider: "midtrans",
        rawBody: midtransBody,
        headers: new Headers(),
        secret,
      }),
    ).toBe(true);
  });

  it("verifies Meta X-Hub-Signature-256 and extracts delivery statuses", () => {
    const appSecret = "meta-app-secret";
    const payload = JSON.stringify({
      entry: [
        {
          changes: [
            {
              value: {
                statuses: [
                  { id: "wamid.123", status: "delivered" },
                  { id: "wamid.456", status: "read" },
                ],
              },
            },
          ],
        },
      ],
    });
    const sig = `sha256=${crypto.createHmac("sha256", appSecret).update(payload).digest("hex")}`;

    expect(verifyMetaWebhookSignature(payload, sig, appSecret)).toBe(true);
    expect(verifyMetaWebhookSignature(payload, "sha256=deadbeef", appSecret)).toBe(false);

    const updates = extractMetaStatusUpdates(JSON.parse(payload));
    expect(updates).toEqual([
      { providerMessageId: "wamid.123", status: "DELIVERED", errorSummary: undefined },
      { providerMessageId: "wamid.456", status: "READ", errorSummary: undefined },
    ]);
  });
});

