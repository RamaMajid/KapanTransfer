import { expect, test } from "@playwright/test";
import { registerAndOnboardUser, signMayarWebhook } from "./helpers/e2e-utils";

test.describe("E2E-03: Batas Paket FREE & Upgrade ke PRO via Signed Webhook", () => {
  test("menampilkan PlanLimitDialog pada invoice ke-4 tanpa menghapus form lalu membuka CSV setelah upgrade PRO", async ({
    page,
  }) => {
    await registerAndOnboardUser(page, { businessName: "Freelancer Pro E2E" });

    const clientRes = await page.request.post("/api/v1/clients", {
      data: {
        name: "Klien Limit",
        whatsappNumber: "081211112222",
        email: "limit@klien.test",
      },
    });
    const clientId = ((await clientRes.json()) as { data: { id: string } }).data.id;

    // Issue 3 active invoices to exhaust FREE monthly quota (3/3)
    for (let i = 1; i <= 3; i++) {
      const res = await page.request.post("/api/v1/invoices", {
        data: {
          clientId,
          items: [{ description: `Jasa Batch ${i}`, quantity: 1, unitPriceIdr: 500_000 }],
          dueDate: "2027-03-10",
          reminderTone: "SOPAN",
          sendImmediately: true,
        },
      });
      expect(res.status()).toBe(201);
    }

    // Attempt 4th invoice via UI -> PlanLimitDialog opens while preserving form text
    await page.goto("/invoices/new");
    await page.getByLabel("Deskripsi item 1").fill("Tagihan Keempat Tetap Utuh");
    await page.getByLabel("Harga satuan (IDR)").fill("750000");
    await page.getByRole("button", { name: "Terbitkan & Jadwalkan Pengingat" }).click();

    const limitDialog = page.locator("dialog[open]");
    await expect(limitDialog).toBeVisible();
    await expect(limitDialog.getByText("Batas paket aktif tercapai")).toBeVisible();
    await limitDialog.getByRole("button", { name: "Tutup", exact: true }).click();

    // Input must remain preserved after closing dialog
    await expect(page.getByLabel("Deskripsi item 1")).toHaveValue("Tagihan Keempat Tetap Utuh");

    // Upgrade to PRO via /billing + signed payment webhook
    const checkoutRes = await page.request.post("/api/v1/billing/checkout", {
      data: { planCode: "PRO", isFoundingMember: false },
    });
    expect(checkoutRes.status()).toBe(201);
    const checkoutJson = (await checkoutRes.json()) as {
      data: { providerRef: string; amountIdr: number };
    };

    const webhookBody = JSON.stringify({
      event_id: `evt_e2e_${Date.now()}`,
      event: "payment.received",
      data: {
        reference_id: checkoutJson.data.providerRef,
        amount: checkoutJson.data.amountIdr,
        status: "PAID",
      },
    });

    const whRes = await page.request.post("/api/v1/webhooks/payment/mayar", {
      data: webhookBody,
      headers: {
        "content-type": "application/json",
        "x-mayar-signature": signMayarWebhook(webhookBody),
      },
    });
    expect(whRes.status()).toBe(200);

    // Billing page now reflects PRO plan and CSV export succeeds
    await page.goto("/billing");
    await expect(page.getByText("PRO").first()).toBeVisible();

    const csvRes = await page.request.get("/api/v1/invoices/export.csv");
    expect(csvRes.status()).toBe(200);
    expect(csvRes.headers()["content-type"]).toContain("text/csv");
  });
});
