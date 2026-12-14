import { expect, test } from "@playwright/test";

import { Management, SEED } from "./clavia";

test.describe("passkey policies", () => {
  test.skip(!SEED, "E2E_CLAVIA_SEED names the machine client of the stack; clavia's test/e2e/up.sh writes it.");

  test("an API asks for a passkey from its settings, and asks for nothing more once set back", async ({ page }) => {
    const management = await Management.connect();
    const apiId = await management.createApi();
    try {
      await page.goto(`apis/${apiId}`);
      const passkey = page.getByRole("radio", { name: "A passkey is required" });
      await expect(page.getByRole("radio", { name: "Whatever the sign-in asks" })).toBeChecked();

      await passkey.click();
      // A stronger sign-in refuses whoever cannot give it: saving asks first.
      await page.getByRole("button", { name: "Save change…" }).click();
      await page
        .getByRole("dialog", { name: /^Save this change to / })
        .getByRole("button", { name: "Save change", exact: true })
        .click();
      await expect(page.getByText("Settings saved.")).toBeVisible();
      await page.reload();
      await expect(page.getByRole("radio", { name: "A passkey is required" })).toBeChecked();

      await page.getByRole("radio", { name: "Whatever the sign-in asks" }).click();
      await page.getByRole("button", { name: "Save change", exact: true }).click();
      await expect(page.getByText("Settings saved.")).toBeVisible();
      await page.reload();
      await expect(page.getByRole("radio", { name: "Whatever the sign-in asks" })).toBeChecked();
    } finally {
      await management.deleteApi(apiId);
      await management.dispose();
    }
  });

  test("no connection but a pool or the email one offers a passkey", async ({ page }) => {
    await page.goto("connections/password");
    await expect(page.getByRole("switch", { name: "Offer a passkey after sign-in" })).toBeVisible();

    await page.goto("connections/google");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.getByRole("switch", { name: "Offer a passkey after sign-in" })).toHaveCount(0);
  });
});
