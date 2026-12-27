import { expect, test } from "@playwright/test";
import { createValidPngBuffer, registerAndOnboardUser } from "./helpers/e2e-utils";

test.describe("E2E-02: Halaman Publik Mobile (390x844) -> Unggah Bukti -> Verifikasi Lunas", () => {
  test("klien bayar manual di viewport mobile dan owner memverifikasi lunas", async ({
    browser,
    page,
  }) => {
    await registerAndOnboardUser(page, { businessName: "Agensi Kilat E2E" });

    // Create client & single active invoice via API inside authenticated context for speed
    const clientRes = await page.request.post("/api/v1/clients", {
      data: {
        name: "Pak Hendra",
        companyName: "CV Maju Jaya",
        whatsappNumber: "081377776666",
        email: "hendra@majujaya.test",
      },
    });
    expect(clientRes.status()).toBe(201);
    const clientJson = (await clientRes.json()) as { data: { id: string } };

    const invRes = await page.request.post("/api/v1/invoices", {
      data: {
        clientId: clientJson.data.id,
        items: [{ description: "Pengembangan Landing Page", quantity: 1, unitPriceIdr: 2_500_000 }],
        dueDate: "2027-02-20",
        reminderTone: "PROFESIONAL",
        sendImmediately: true,
      },
    });
    expect(invRes.status()).toBe(201);
    const invJson = (await invRes.json()) as {
      data: { id: string; invoiceNumber: string; publicUrl: string };
    };
    const publicPath = new URL(invJson.data.publicUrl).pathname;

    // 1. Client opens /i/[token] WITHOUT login on 390x844 mobile viewport
    const mobileContext = await browser.newContext({
      viewport: { width: 390, height: 844 },
    });
    const clientPage = await mobileContext.newPage();
    await clientPage.goto(publicPath);

    await expect(clientPage.getByRole("heading", { name: invJson.data.invoiceNumber })).toBeVisible();
    await expect(clientPage.getByText("Rp 2.500.000").first()).toBeVisible();

    // Check zero horizontal overflow on mobile 390px
    const overflow = await clientPage.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
    );
    expect(overflow).toBe(false);

    // Verify PDF download endpoint returns valid 200 application/pdf
    const pdfHref = await clientPage.getByRole("link", { name: "Unduh PDF Tagihan" }).getAttribute("href");
    expect(pdfHref).toBeTruthy();
    const pdfRes = await clientPage.request.get(pdfHref!);
    expect(pdfRes.status()).toBe(200);
    expect(pdfRes.headers()["content-type"]).toContain("application/pdf");

    // Upload valid PNG proof
    await clientPage.locator('input[type="file"]').setInputFiles({
      name: "bukti-bca.png",
      mimeType: "image/png",
      buffer: createValidPngBuffer(),
    });
    await clientPage.getByLabel("Catatan transfer (opsional)").fill("Transfer BCA a.n. Hendra");
    await clientPage.getByRole("button", { name: "Kirim Bukti Transfer" }).click();

    await expect(clientPage.getByText("Bukti transfer sedang diverifikasi")).toBeVisible();

    // 2. Owner opens /invoices/[id], views signed proof, and approves -> PAID
    await page.goto(`/invoices/${invJson.data.id}`);
    await expect(page.getByText("Cek Bukti").first()).toBeVisible();
    await page.getByRole("button", { name: "Lihat Bukti Aman" }).click();
    await expect(page.getByAltText("Pratinjau bukti transfer klien")).toBeVisible();

    await page.getByRole("button", { name: "Setujui & Tandai Lunas" }).click();
    await expect(
      page.getByText("Bukti transfer disetujui dan tagihan ditandai lunas."),
    ).toBeVisible();
    await expect(page.getByText("Lunas", { exact: true }).first()).toBeVisible();

    // 3. Reload public page -> now displays PAID receipt state
    await clientPage.reload();
    await expect(clientPage.getByText("Tagihan ini sudah lunas")).toBeVisible();

    await mobileContext.close();
  });
});
