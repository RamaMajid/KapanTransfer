import crypto from "node:crypto";
import { expect, type Page } from "@playwright/test";

export function uniqueEmail(prefix: string): string {
  const rand = crypto.randomBytes(4).toString("hex");
  return `${prefix}-${Date.now()}-${rand}@kapantransfer.test`;
}

/**
 * Valid 1x1 PNG image buffer (real PNG magic bytes 89 50 4E 47 0D 0A 1A 0A).
 */
export function createValidPngBuffer(): Buffer {
  return Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
    "base64",
  );
}

export function signMayarWebhook(rawBody: string): string {
  const secret = process.env.PAYMENT_WEBHOOK_SECRET ?? "e2e-payment-webhook-secret";
  return crypto.createHmac("sha256", secret).update(rawBody, "utf8").digest("hex");
}

/**
 * Register a brand-new user through the real /register UI and finish 60-second /onboarding.
 */
export async function registerAndOnboardUser(
  page: Page,
  opts: { businessName: string; email?: string; password?: string },
) {
  const email = opts.email ?? uniqueEmail("owner");
  const password = opts.password ?? "KapanTransfer#2027";

  await page.goto("/register");
  await page.locator('input[name="name"]').fill(opts.businessName);
  await page.locator('input[name="email"]').fill(email);
  await page.locator('input[name="password"]').fill(password);
  await page.locator('input[name="confirmPassword"]').fill(password);

  await expect(page.getByText("Kata sandi cocok dan siap didaftarkan.")).toBeVisible();
  await page.getByRole("button", { name: "Daftar & Lanjut Pengaturan Usaha" }).click();

  await page.waitForURL("**/onboarding**", { timeout: 20_000 });

  await page.getByLabel("Nama usaha atau nama freelancer").fill(opts.businessName);
  await page.getByLabel("Nomor WhatsApp usaha").fill("081234567890");
  await page.getByLabel("Nama bank").fill("BCA");
  await page.getByLabel("Nomor rekening").fill("8420192831");
  await page.getByLabel("Atas nama").fill(opts.businessName);
  await page.getByRole("button", { name: "Simpan & Masuk Dashboard" }).click();

  await page.waitForURL("**/dashboard**", { timeout: 20_000 });
  return { email, password };
}
