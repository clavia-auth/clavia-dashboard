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

    // Opaque to JWT stops nothing (introspection still answers): it saves at once, the bar saying what follows.
    await formats.getByRole("radio", { name: "JWT" }).click();
    await expect(page.getByText("Token format: Opaque → JWT")).toBeVisible();
    await page.getByRole("button", { name: "Save change", exact: true }).click();
    await expect(page.getByText("Settings saved.")).toBeVisible();
    await page.reload();

    await expect(page.getByRole("group", { name: "Token format" }).getByRole("radio", { name: "JWT" })).toBeChecked();
    await expect(page.getByText("JWT access tokens")).toBeVisible();

    // Back to opaque, an API checking JWTs alone could no longer read its tokens: saving asks first.
    await page.getByRole("group", { name: "Token format" }).getByRole("radio", { name: "Opaque" }).click();
    await page.getByRole("button", { name: "Save change…" }).click();
    const ask = page.getByRole("dialog", { name: /^Save this change to / });
    await expect(ask.getByText("introspect", { exact: false }).first()).toBeVisible();
    await ask.getByRole("button", { name: "Save change", exact: true }).click();
    await expect(page.locator("[data-sonner-toast]").first()).toHaveText(/^Settings saved\./);
    await expect(page.getByText("Opaque access tokens")).toBeVisible();
    expect(errors).toEqual([]);
  } finally {
    await management.deleteApi(apiId);
    await management.dispose();
  }
});
