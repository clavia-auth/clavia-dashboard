import { expect, test } from "@playwright/test";

import { Management, SEED } from "./clavia";

test.skip(!SEED, "E2E_CLAVIA_SEED names the machine client of the stack; clavia's test/e2e/up.sh writes it.");

// An organization the operator creates: a member found by address and added, a role given within it, the member removed
// and the organization deleted with its name typed.
test.describe("organizations", () => {
  test("an organization is created, takes a member, gives them a role within it, and is deleted", async ({ page }) => {
    const run = Math.random().toString(36).slice(2, 10);
    const name = `e2e-${run}`;
    const displayName = `End to end ${run}`;
    const management = await Management.connect();
    const [userId] = await management.createUsers(1);
    const { email } = await management.user(userId!);
    const roleId = await management.createRole();
    let organizationId: string | undefined;

    try {
      await page.goto("organizations");
      await expect(page.getByRole("heading", { level: 1, name: "Organizations" })).toBeVisible();
      await page.getByRole("button", { name: "Create organization" }).click();
      const form = page.getByRole("dialog", { name: "Create an organization" });
      // The name is made from the display name, and stays the operator's to change.
      await form.getByLabel("Display name").fill(displayName);
      await expect(form.getByLabel("Name", { exact: true })).toHaveValue(`end-to-end-${run}`);
      await form.getByLabel("Name", { exact: true }).fill(name);
      await form.getByRole("button", { name: "Create organization" }).click();

      // Its page, then its members: nobody yet.
      await expect(page.getByRole("heading", { level: 1, name: displayName })).toBeVisible();
      organizationId = /\/organizations\/(org_[A-Za-z0-9]+)/.exec(page.url())?.[1];
      await page.getByRole("link", { name: "Members" }).click();
      await expect(page.getByText("Nobody belongs to it yet")).toBeVisible();

      // A member, found by address.
      await page.getByRole("button", { name: "Add members…" }).click();
      const picker = page.getByRole("dialog", { name: `Add members to ${displayName}` });
      await picker.getByLabel("Search by email").fill(email);
      await picker.getByRole("checkbox", { name: new RegExp(email.replaceAll(".", "\\.")) }).check();
      await picker.getByRole("button", { name: "Add members" }).click();
      await expect(picker).toBeHidden();
      await expect(page.getByRole("link", { name: email, exact: true })).toBeVisible();

      // A role within it.
      await page.getByRole("link", { name: new RegExp(`roles in ${displayName}$`) }).click();
      await expect(page.getByText("No roles within it")).toBeVisible();
      await page.getByRole("button", { name: "Change roles…" }).click();
      const roles = page.getByRole("dialog", { name: new RegExp(`roles in ${displayName}$`) });
      const role = await management.roleName(roleId);
      await roles.getByRole("checkbox", { name: new RegExp(`^${role}`) }).check();
      await roles.getByRole("button", { name: "Save roles" }).click();
      await expect(roles).toBeHidden();
      await expect(page.getByRole("list", { name: `Roles held within ${displayName}` }).getByText(role)).toBeVisible();

      // Its own colour, worn by the pages of a request naming it.
      await page.goto(`organizations/${organizationId}/branding`);
      await page.getByLabel("Colour, as # and six hexadecimal digits").fill("#1f2a44");
      await page.getByRole("button", { name: "Save look" }).click();
      await expect(page.getByText("Look saved.")).toBeVisible();
      await page.reload();
      await expect(page.getByLabel("Colour, as # and six hexadecimal digits")).toHaveValue("#1f2a44");

      // On the person's page: the organization among theirs, and what they may do within it.
      await page.goto(`users/${userId}/organizations`);
      await expect(page.getByRole("link", { name: new RegExp(`^${displayName}`) })).toBeVisible();
      await page.goto(`users/${userId}/roles`);
      await page.getByRole("combobox", { name: "Within" }).selectOption({ label: `Within ${displayName}` });
      await expect(page.getByRole("heading", { name: new RegExp(`may do in ${displayName}$`) })).toBeVisible();
      await page.goto(`organizations/${organizationId}/members`);

      // Removed, then the organization deleted with its name typed.
      await page.getByRole("link", { name: "Members" }).click();
      await page.getByRole("button", { name: new RegExp(`^Remove .* from ${displayName}…$`) }).click();
      await page.getByRole("dialog").getByRole("button", { name: "Remove" }).click();
      await expect(page.getByText("Nobody belongs to it yet")).toBeVisible();
      await page.getByRole("button", { name: "More" }).click();
      await page.getByRole("menuitem", { name: "Delete organization…" }).click();
      const remove = page.getByRole("dialog", { name: `Delete ${displayName}?` });
      await remove.getByLabel(/to confirm/).fill(name);
      await remove.getByRole("button", { name: "Delete organization" }).click();
      await expect(page).toHaveURL(/\/organizations$/);
      organizationId = undefined;
    } finally {
      // The stack is shared: what the test made goes, whatever happened.
      if (organizationId !== undefined) await management.deleteOrganization(organizationId).catch(() => undefined);
      await management.deleteRole(roleId).catch(() => undefined);
      await management.deleteUsers([userId!]).catch(() => undefined);
      await management.dispose();
    }
  });
});
