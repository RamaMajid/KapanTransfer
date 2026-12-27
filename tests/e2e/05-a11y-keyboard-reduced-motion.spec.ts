import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { registerAndOnboardUser } from "./helpers/e2e-utils";

test.describe("E2E-05: Accessibility WCAG 2.2 AA, Keyboard-Only & Reduced Motion", () => {
  test("lulus audit axe-core WCAG 2.2 AA di Light & Dark mode serta bebas overflow di 390px", async ({
    page,
  }) => {
    for (const route of ["/", "/login", "/register"]) {
      await page.goto(route);

      // Light mode audit
      const lightResults = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
        .analyze();
      expect(
        lightResults.violations,
        `Axe Light violations on ${route}: ${JSON.stringify(lightResults.violations.map((v) => v.id))}`,
      ).toEqual([]);

      // Toggle to Dark mode, wait for 150ms color transition to settle, and audit again
      await page.getByRole("button", { name: "Ubah ke mode gelap" }).click();
      await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
      await page.waitForTimeout(260);

      const darkResults = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
        .analyze();
      expect(
        darkResults.violations,
        `Axe Dark violations on ${route}: ${JSON.stringify(darkResults.violations.map((v) => v.id))}`,
      ).toEqual([]);

      // Reset to Light mode for next route
      await page.getByRole("button", { name: "Ubah ke mode terang" }).click();
      await page.waitForTimeout(260);
    }

    // Mobile 390x844 horizontal overflow check on Landing & Register
    await page.setViewportSize({ width: 390, height: 844 });
    for (const route of ["/", "/register"]) {
      await page.goto(route);
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
      );
      expect(overflow, `Horizontal overflow on ${route} at 390px`).toBe(false);
    }
  });

  test("mendukung keyboard Escape + focus restore pada ConfirmDialog dan prefers-reduced-motion", async ({
    browser,
  }) => {
    const context = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      reducedMotion: "reduce",
    });
    const page = await context.newPage();

    await registerAndOnboardUser(page, { businessName: "Studio A11y E2E" });
    await page.goto("/clients");

    const addButton = page.getByRole("button", { name: "Tambah Klien" }).first();
    await addButton.focus();
    await page.keyboard.press("Enter");

    const dialog = page.locator("dialog[open]");
    await expect(dialog).toBeVisible();

    // Escape closes native <dialog> and restores focus back to trigger button
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
    await expect(addButton).toBeFocused();

    await context.close();
  });
});
