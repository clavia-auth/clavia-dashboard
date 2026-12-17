import { expect, test } from "@playwright/test";

import { Management, SEED } from "./clavia";

// The system tenant's operator creates a tenant: Clavia makes it at once, with a bootstrap client whose secret the
// dashboard shows once and keeps nowhere. Renaming changes its name and never its slug; deleting it asks for the slug.
test.describe("tenants", () => {
  test("a tenant the operator creates hands out its bootstrap secret once, is renamed, then deleted", async ({
    page,
  }) => {
    const run = Math.random().toString(36).slice(2, 10);
    const slug = `e2e-${run}`;
    // Its slug is made from its name: "E2E 1a2b3c4d" makes "e2e-1a2b3c4d".
    const name = `E2E ${run}`;
    let tenantId: string | undefined;

    try {
      await page.goto("tenants");
      await expect(page.getByRole("heading", { level: 1, name: "Tenants" })).toBeVisible();
      await page.getByRole("button", { name: "Create tenant" }).click();
      const form = page.getByRole("dialog", { name: "Create a tenant" });
      await form.getByLabel("Name").fill(name);
      await expect(form.getByLabel("Slug")).toHaveValue(slug);
      await form.getByRole("button", { name: "Create tenant" }).click();

      // The bootstrap client, its secret once, with where to use it.
      const shown = page.getByRole("dialog", { name: `${name} created` });
      await expect(shown).toBeVisible();
      await expect(shown.getByText(`auth.${slug}.`, { exact: false }).first()).toBeVisible();
      await shown.getByRole("button", { name: "Show" }).click();
      const secret = (await shown.locator(".cl-secret-value").innerText()).trim();
      expect(secret).toHaveLength(43);
      await shown.getByLabel("I have stored it somewhere safe").check();
      await shown.getByRole("button", { name: "Done" }).click();
      await expect(shown).toBeHidden();

      // Shown once: the page never holds it again.
      await page.reload();
      await expect(page.getByText(secret)).toHaveCount(0);

      // Its page: its slug, which never changes, and its name, which does.
      await page.getByRole("link", { name: new RegExp(`^${name}`) }).click();
      await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
      tenantId = /\/tenants\/([^/?]+)/.exec(page.url())?.[1];
      await expect(page.getByText(`management.${slug}.`, { exact: false }).first()).toBeVisible();
      await expect(page.getByText(secret)).toHaveCount(0);
      const renamed = `${name} renamed`;
      await page.getByRole("textbox", { name: "Name" }).fill(renamed);
      await page.getByRole("button", { name: "Rename tenant" }).click();
      await expect(page.getByRole("heading", { level: 1, name: renamed })).toBeVisible();

      // Deleting it cannot be undone: the slug is typed.
      await page.getByRole("button", { name: "More" }).click();
      await page.getByRole("menuitem", { name: "Delete tenant…" }).click();
      const remove = page.getByRole("dialog", { name: `Delete ${renamed}?` });
      const confirm = remove.getByRole("button", { name: "Delete tenant" });
      await expect(confirm).toBeDisabled();
      await remove.getByLabel(/to confirm/).fill(slug);
      await confirm.click();
      await expect(page).toHaveURL(/\/tenants$/);
      await expect(page.getByRole("link", { name: new RegExp(`^${renamed}`) })).toHaveCount(0);
      tenantId = undefined;
    } finally {
      // The stack is shared: a tenant left behind by a failed run goes.
      if (tenantId !== undefined && SEED) {
        const management = await Management.connect();
        await management.deleteTenant(tenantId).catch(() => undefined);
        await management.dispose();
      }
    }
  });

  test("the system tenant offers no deletion", async ({ page }) => {
    await page.goto("tenants");
    // Whatever the deployment calls it, the system tenant's row is the one with the System badge.
    const row = page.getByRole("row").filter({ has: page.getByText("System", { exact: true }) });
    await row.getByRole("link").first().click();
    await expect(page.getByText("is never deleted")).toBeVisible();
    await expect(page.getByRole("button", { name: "More" })).toHaveCount(0);
  });

  // The stack keeps keys in Clavia's database (its signing and SAML backends are postgres): a tenant's keys can go to
  // no provider there, and the page says so rather than offering to.
  test("a tenant's keys are in Clavia's database where no provider keeps them", async ({ page }) => {
    await page.goto("tenants");
    const row = page.getByRole("row").filter({ hasText: "acme" }).first();
    await row.getByRole("link").first().click();
    const keys = page.locator("section").filter({ has: page.getByRole("heading", { name: "Keys at the provider" }) });
    await expect(keys.getByText("In Clavia's database", { exact: true })).toHaveCount(3);
    await expect(keys.getByText(/This instance keeps no .* at a provider/)).toHaveCount(3);
    await expect(keys.getByRole("button", { name: "Name at the provider…" })).toHaveCount(0);
  });
});
