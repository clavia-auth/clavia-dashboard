import { expect, test } from "@playwright/test";

import { Management, SEED } from "./clavia";

test.describe("open registration", () => {
  test.skip(!SEED, "E2E_CLAVIA_SEED names the machine client of the stack; clavia's test/e2e/up.sh writes it.");

  test("an operator finds the applications nobody vetted, and opens an API to them", async ({ page }) => {
    const management = await Management.connect();
    const unvetted = await management.registerOpenly();
    const apiId = await management.createApi();
    try {
      await page.goto("applications");
      await page.getByRole("combobox", { name: "Registration" }).click();
      await page.getByRole("option", { name: "Unvetted: registered themselves" }).click();
      await expect(page).toHaveURL(/[?&]registration=open/);

      const row = page.getByRole("row").filter({ hasText: unvetted.name });
      await expect(row).toBeVisible();
      await expect(row.getByText("Unvetted", { exact: true })).toBeVisible();

      await page.getByRole("combobox", { name: "Registration" }).click();
      await page.getByRole("option", { name: "Registered with an access token" }).click();
      await expect(page).toHaveURL(/[?&]registration=protected/);
      await expect(page.getByRole("row").filter({ hasText: unvetted.name })).toHaveCount(0);

      await page.goto(`apis/${apiId}`);
      const open = page.getByRole("switch", { name: "Applications nobody vetted may get tokens" });
      await expect(open).not.toBeChecked();
      await open.click();
      await page.getByRole("button", { name: "Save settings" }).click();
      await expect(page.getByText("Settings saved.")).toBeVisible();
      await page.reload();
      await expect(page.getByRole("switch", { name: "Applications nobody vetted may get tokens" })).toBeChecked();
    } finally {
      await management.deleteApi(apiId);
      await management.deleteClient(unvetted.clientId);
      await management.dispose();
    }
  });

  test("the server's own API cannot be opened to them", async ({ page }) => {
    const management = await Management.connect();
    try {
      await page.goto(`apis/${await management.managementApiId()}`);

      await expect(page.getByRole("button", { name: "Save settings" })).toBeVisible();
      await expect(page.getByRole("switch", { name: "Applications nobody vetted may get tokens" })).toHaveCount(0);
    } finally {
      await management.dispose();
    }
  });
});
