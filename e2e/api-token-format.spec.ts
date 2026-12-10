import { expect, test } from "@playwright/test";

import { Management, SEED } from "./clavia";
import { watchForErrors } from "./support";

test.skip(!SEED, "E2E_CLAVIA_SEED names the machine client of the stack; clavia's test/e2e/up.sh writes it.");

test("an API's tokens become JWTs from its settings", async ({ page }) => {
  const errors = watchForErrors(page);
  const management = await Management.connect();
  const apiId = await management.createApi();
  try {
    await page.goto(`apis/${apiId}`);
    const formats = page.getByRole("group", { name: "Token format" });
    await expect(formats.getByRole("radio", { name: "Opaque" })).toBeChecked();

    await formats.getByRole("radio", { name: "JWT" }).click();
    await page.getByRole("button", { name: "Save settings" }).click();
    await expect(page.getByText("Settings saved.")).toBeVisible();
    await page.reload();

    await expect(page.getByRole("group", { name: "Token format" }).getByRole("radio", { name: "JWT" })).toBeChecked();
    expect(errors).toEqual([]);
  } finally {
    await management.deleteApi(apiId);
    await management.dispose();
  }
});
