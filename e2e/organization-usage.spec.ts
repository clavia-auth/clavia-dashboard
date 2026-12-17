import { expect, test } from "@playwright/test";

import { Management, SEED } from "./clavia";
import { watchForErrors } from "./support";

test.skip(!SEED, "E2E_CLAVIA_SEED names the machine client of the stack; clavia's test/e2e/up.sh writes it.");

test("an application's requests come to name an organization from its settings", async ({ page }) => {
  const errors = watchForErrors(page);
  const management = await Management.connect();
  const { clientId } = await management.createWebClient();
  try {
    await page.goto(`applications/${encodeURIComponent(clientId)}`);
    const usage = page.getByRole("group", { name: "Requests name an organization" });
    await expect(usage.getByRole("radio", { name: "Never" })).toBeChecked();

    // Allowing one refuses nothing that worked: it saves at once, the bar saying what changes.
    await usage.getByRole("radio", { name: "When it names one" }).click();
    await expect(page.getByText("Organizations: never named → may be named")).toBeVisible();
    await page.getByRole("button", { name: "Save change", exact: true }).click();
    await expect(page.getByText("Settings saved.")).toBeVisible();
    await page.reload();
    await expect(
      page
        .getByRole("group", { name: "Requests name an organization" })
        .getByRole("radio", { name: "When it names one" }),
    ).toBeChecked();

    // Back to never, a request naming one would be refused: saving asks first.
    await page
      .getByRole("group", { name: "Requests name an organization" })
      .getByRole("radio", { name: "Never" })
      .click();
    await page.getByRole("button", { name: "Save change…" }).click();
    const ask = page.getByRole("dialog", { name: /^Save this change to / });
    await expect(ask.getByText("naming an organization", { exact: false }).first()).toBeVisible();
    await ask.getByRole("button", { name: "Save change", exact: true }).click();
    await expect(page.locator("[data-sonner-toast]").first()).toHaveText(/^Settings saved\./);
    expect(errors).toEqual([]);
  } finally {
    await management.deleteClient(clientId);
    await management.dispose();
  }
});
