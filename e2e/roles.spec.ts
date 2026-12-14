import { expect, test } from "@playwright/test";

import { Management, SEED } from "./clavia";
import { watchForErrors } from "./support";

test.skip(!SEED, "E2E_CLAVIA_SEED names the machine client of the stack; clavia's test/e2e/up.sh writes it.");

// The role and the API are made under names no other test uses, and deleted after, whatever happens.
test("an operator creates a role, gives it a permission, and deletes it typing its name", async ({ page }) => {
  const errors = watchForErrors(page);
  const management = await Management.connect();
  const reports = await management.createApiNamed(["reports:read", "reports:write"]);
  const name = `e2e role ${Math.random().toString(36).slice(2, 10)}`;
  let roleId: string | undefined;
  let deleted = false;
  try {
    await page.goto("roles");
    await page.getByRole("button", { name: "Create role" }).click();
    const create = page.getByRole("dialog", { name: "Create a role" });
    await create.getByLabel("Name", { exact: true }).fill(name);
    await create.getByRole("button", { name: "Create and choose permissions" }).click();

    // Creating it leads to its permissions.
    await expect(page).toHaveURL(/\/roles\/[0-9a-f-]{36}\/permissions$/);
    roleId = page.url().split("/").at(-2);
    await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();

    const permissions = page.getByRole("group", { name: `Permissions of ${reports.name}` });
    await permissions.getByRole("checkbox", { name: "reports:read" }).check();
    // The change bar counts the change and says what saving does: nobody holds the role yet.
    await expect(page.getByText("1 unsaved change: 1 added")).toBeVisible();
    await expect(page.getByText(`Nobody holds ${name} yet, so saving changes no one's token.`)).toBeVisible();
    await page.getByRole("button", { name: "Save permissions" }).click();
    await expect(page.getByText("Permissions saved.")).toBeVisible();
    await expect(page.getByText("1 unsaved change")).toBeHidden();

    await page.reload();
    await expect(
      page
        .getByRole("group", { name: `Permissions of ${reports.name}` })
        .getByRole("checkbox", { name: "reports:read" }),
    ).toBeChecked();

    // Deleting cannot be undone: the role's name is typed before the button does anything.
    await page.getByRole("button", { name: "More" }).click();
    await page.getByRole("menuitem", { name: "Delete role…" }).click();
    const confirm = page.getByRole("dialog", { name: `Delete ${name}?` });
    const button = confirm.getByRole("button", { name: "Delete role" });
    await expect(button).toBeDisabled();
    await confirm.getByRole("textbox").fill(name);
    await button.click();

    await expect(page).toHaveURL(/\/dashboard\/roles$/);
    deleted = true;
    expect(errors).toEqual([]);
  } finally {
    if (roleId !== undefined && !deleted) await management.deleteRole(roleId);
    await management.deleteApi(reports.id);
    await management.dispose();
  }
});
