import { expect, test } from "@playwright/test";

test.describe("E2E-04: Authorization Boundaries & Custom Error Pages", () => {
  test("redirect unauthenticated dashboard access, enforce 401 envelope, and render branded 404", async ({
    page,
  }) => {
    // 1. Visiting /dashboard without session redirects cleanly to /login?next=%2Fdashboard
    await page.goto("/dashboard");
    await page.waitForURL("**/login?next=%2Fdashboard**", { timeout: 15_000 });
    await expect(page.getByRole("heading", { name: "Masuk ke KapanTransfer" })).toBeVisible();

    // 2. Private API returns 401 standard JSON envelope without stack trace
    const apiRes = await page.request.get("/api/v1/invoices");
    expect(apiRes.status()).toBe(401);
    const body = (await apiRes.json()) as {
      error: { code: string; message: string; request_id: string };
    };
    expect(body.error.code).toBe("UNAUTHORIZED");
    expect(body.error.request_id).toBeTruthy();
    expect(JSON.stringify(body)).not.toContain("at Object");

    // 3. Invalid public token renders branded 404 page
    const notFoundRes = await page.goto("/i/token-tidak-valid-sama-sekali");
    expect(notFoundRes?.status()).toBe(404);
    await expect(page.getByRole("heading", { name: "Halaman tidak ditemukan" })).toBeVisible();
    await expect(page.getByAltText("Logo KapanTransfer")).toBeVisible();

    // 4. Invalid webhook signature returns 401
    const badWh = await page.request.post("/api/v1/webhooks/payment/mayar", {
      data: JSON.stringify({
        event_id: "bad_evt_1",
        event: "payment.received",
        data: { reference_id: "sub_x", amount: 149000, status: "PAID" },
      }),
      headers: {
        "content-type": "application/json",
        "x-mayar-signature": "invalid-signature",
      },
    });
    expect(badWh.status()).toBe(401);
  });
});
