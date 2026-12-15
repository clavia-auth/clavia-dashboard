import { expect, test } from "@playwright/test";

import { Management, SEED } from "./clavia";
import { watchForErrors } from "./support";

// Each test makes an API under a name no other test uses, and deletes it after.
test.describe("an API", () => {
  test.skip(!SEED, "E2E_CLAVIA_SEED names the machine client of the stack; clavia's test/e2e/up.sh writes it.");

  test("is created from the list, given a permission, then deleted with its name typed", async ({ page }) => {
    const errors = watchForErrors(page);
    const management = await Management.connect();
    const run = Math.random().toString(36).slice(2, 10);
    const name = `e2e API ${run}`;
    let apiId: string | undefined;
    try {
      await page.goto("apis");
      await expect(page.getByText("also called resource servers in OAuth")).toBeVisible();
      await page.getByRole("button", { name: "Create API" }).click();
      const create = page.getByRole("dialog", { name: "Create an API" });
      await create.getByLabel("Name", { exact: true }).fill(name);
      await create.getByLabel("Audience").fill(`https://e2e-${run}.clavia.test/`);
      await create.getByRole("button", { name: "Create and add permissions" }).click();

      await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
      await expect(page).toHaveURL(/\/permissions$/);
      apiId = new URL(page.url()).pathname.split("/").at(-2);
      await expect(page.getByText("Roles enforced", { exact: true })).toBeVisible();

      await page.getByRole("button", { name: "Add permission" }).click();
      await page.getByRole("textbox", { name: "Permission 1 value" }).fill("read:reports");
      // Adding takes nothing from anyone: it saves at once.
      await page.getByRole("button", { name: "Save permissions", exact: true }).click();
      await expect(page.getByText("Permissions saved.")).toBeVisible();

      await page.getByRole("button", { name: "More" }).click();
      await page.getByRole("menuitem", { name: "Delete API…" }).click();
      const confirm = page.getByRole("dialog", { name: `Delete ${name}?` });
      await expect(confirm.getByText(/lose access|Nothing live/)).toBeVisible();
      const remove = confirm.getByRole("button", { name: "Delete API" });
      await expect(remove).toBeDisabled();
      await confirm.getByRole("textbox").fill(name);
      await remove.click();

      await expect(page).toHaveURL(/\/dashboard\/apis$/);
      apiId = undefined;
      expect(errors).toEqual([]);
    } finally {
      if (apiId !== undefined) await management.deleteApi(apiId);
      await management.dispose();
    }
  });

  test("lists who loses a permission before removing it, and counts the people who lose the API", async ({ page }) => {
    const errors = watchForErrors(page);
    const management = await Management.connect();
    const reports = await management.createApiNamed(["read:reports", "export:reports"], { enforceRoles: true });
    const job = await management.createMachineClient();
    const people = await management.createUsers(2);
    // Two people hold a role granting both permissions: Clavia counts the role's holders.
    const analyst = await management.createRoleOn(reports.id, ["read:reports", "export:reports"], people);
    try {
      // A machine application granted export:reports, from the API's Machine access tab.
      await page.goto(`apis/${reports.id}/applications`);
      const card = page.getByRole("listitem").filter({ hasText: job.clientId });
      await card.getByRole("switch", { name: `Authorize ${job.name}` }).click();
      await card.getByRole("checkbox", { name: "export:reports" }).check();
      await card.getByRole("button", { name: "Authorize" }).click();
      await expect(page.getByText("Access saved.")).toBeVisible();

      await page.goto(`apis/${reports.id}/permissions`);
      await page.getByRole("button", { name: "Remove export:reports" }).click();
      await page.getByRole("button", { name: "Save permissions…" }).click();
      const ask = page.getByRole("dialog", { name: `Remove export:reports from ${reports.name}?` });
      await expect(ask.getByRole("listitem").filter({ hasText: job.name })).toContainText("as itself");
      await expect(ask.getByRole("listitem").filter({ hasText: analyst.name })).toContainText(
        `Role ${analyst.name}, held by 2 people: export:reports`,
      );
      await ask.getByRole("button", { name: "Remove and save" }).click();
      await expect(page.getByText("Permissions saved.")).toBeVisible();
      await expect(page.getByRole("textbox", { name: "Permission 2 value" })).toHaveCount(0);

      // The role still grants read:reports: its two holders lose the API with it.
      await page.getByRole("button", { name: "More" }).click();
      await page.getByRole("menuitem", { name: "Delete API…" }).click();
      const confirm = page.getByRole("dialog", { name: `Delete ${reports.name}?` });
      await expect(confirm.getByText(/and 2 people lose access\./)).toBeVisible();
      await confirm.getByRole("button", { name: "Cancel" }).click();
      expect(errors).toEqual([]);
    } finally {
      await management.deleteRole(analyst.id);
      await management.deleteUsers(people);
      await management.deleteClient(job.clientId);
      await management.deleteApi(reports.id);
      await management.dispose();
    }
  });
});
