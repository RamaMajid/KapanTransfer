import { expect, test } from "@playwright/test";
import { registerAndOnboardUser } from "./helpers/e2e-utils";

test.describe("E2E-01: Onboarding 60 Detik & Penerbitan Invoice Termin", () => {
  test("mendaftar, onboarding rekening bank, menambah klien, dan menerbitkan termin DP + Pelunasan", async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    page.on("pageerror", (err) => consoleErrors.push(err.message));

    await registerAndOnboardUser(page, { businessName: "Studio Aksara E2E" });

    // 1. Add first client via /clients modal
    await page.goto("/clients");
    await page.getByRole("button", { name: "Tambah Klien" }).first().click();

    const dialog = page.locator("dialog[open]");
    await expect(dialog).toBeVisible();
    await dialog.getByLabel("Nama kontak klien").fill("Ibu Ratna");
    await dialog.getByLabel("Nama perusahaan / instansi").fill("PT Sinar Karya");
    await dialog.getByLabel("Nomor WhatsApp").fill("081299998888");
    await dialog.getByLabel("Email").fill("ratna@sinarkarya.test");
    await dialog.getByRole("button", { name: "Simpan Klien" }).click();

    await expect(page.getByText("Ibu Ratna").first()).toBeVisible();

    // 2. Create installment invoice (DP 50% + Pelunasan 50%) on /invoices/new
    await page.goto("/invoices/new");
    await page.getByLabel("Deskripsi item 1").fill("Desain Identitas Visual & Website");
    await page.getByLabel("Harga satuan (IDR)").fill("4000000");

    // Enable installment split
    await page.getByLabel("Pecah menjadi beberapa termin (DP & Pelunasan)").check();
    await expect(page.getByText("Nominal termin sudah pas")).toBeVisible();

    // Ensure Sopan tone preview updates
    await expect(page.getByText("Studio Aksara E2E").first()).toBeVisible();

    await page.getByRole("button", { name: "Terbitkan & Jadwalkan Pengingat" }).click();
    await page.waitForURL("**/invoices", { timeout: 20_000 });

    // Expect both DP 50% and Pelunasan 50% invoices visible
    await expect(page.getByText("DP 50%").first()).toBeVisible();
    await expect(page.getByText("Pelunasan 50%").first()).toBeVisible();

    // Open first invoice detail and confirm /i/[token] public link + 1-Click WA link
    await page.getByRole("link", { name: "Buka Detail" }).first().click();
    await page.waitForURL("**/invoices/**", { timeout: 15_000 });

    const waLink = page.getByRole("link", { name: "Kirim via 1-Click WA" });
    await expect(waLink).toHaveAttribute("href", /https:\/\/wa\.me\/6281299998888/);

    const previewLink = page.getByRole("link", { name: "Pratinjau Halaman Klien" });
    await expect(previewLink).toHaveAttribute("href", /\/i\//);

    expect(consoleErrors).toEqual([]);
  });
});
