import { expect, test } from "@playwright/test";

import { Management, SEED } from "./clavia";
import { watchForErrors } from "./support";

test("a search that finds nobody says so, and clears", async ({ page }) => {
  const errors = watchForErrors(page);
  await page.goto("users");
  const search = page.getByRole("searchbox", { name: "Search by email" });

  await search.fill(`nobody-${Math.random().toString(36).slice(2, 10)}`);

  await expect(page.getByRole("heading", { name: "No match" })).toBeVisible();
  await page.getByRole("link", { name: "Clear the search" }).click();
  await expect(page).toHaveURL(/\/dashboard\/users$/);
  await expect(search).toHaveValue("");
  await expect(page.getByRole("table")).toBeVisible();
  expect(errors).toEqual([]);
});

// Each test makes a person under an address no other test uses, and deletes them after.
test.describe("creating a user", () => {
  test.skip(!SEED, "E2E_CLAVIA_SEED names the machine client of the stack; clavia's test/e2e/up.sh writes it.");

  const address = (way: string) => `e2e-${way}-${Math.random().toString(36).slice(2, 10)}@clavia.test`;

  test("with an invitation makes the account without a password, and mails the link", async ({ page }) => {
    const management = await Management.connect();
    const email = address("invited");
    let userId: string | undefined;
    try {
      await page.goto("users");
      await page.getByRole("button", { name: "Create user" }).click();
      const dialog = page.getByRole("dialog", { name: "Create a user" });
      await dialog.getByLabel("Email", { exact: true }).fill(email);
      await expect(dialog.getByRole("radio", { name: "Send an invitation" })).toBeChecked();
      await dialog.getByRole("button", { name: "Create user" }).click();

      // The account opens only once the link is sent: a refused mail keeps the dialog open, saying so.
      await expect(page).toHaveURL(/\/users\/[0-9a-f-]{36}$/);
      userId = page.url().split("/").pop();
      expect(await management.user(userId!)).toMatchObject({ email, has_password: false, email_verified: false });
    } finally {
      if (userId !== undefined) await management.deleteUser(userId);
      await management.dispose();
    }
  });

  test("with a password sets it, and confirms the address when asked", async ({ page }) => {
    const management = await Management.connect();
    const email = address("password");
    let userId: string | undefined;
    try {
      await page.goto("users");
      await page.getByRole("button", { name: "Create user" }).click();
      const dialog = page.getByRole("dialog", { name: "Create a user" });
      await dialog.getByLabel("Email", { exact: true }).fill(email);
      await dialog.getByRole("radio", { name: "Set a password now" }).check();
      await dialog.getByLabel("Password", { exact: true }).fill(`e2e-${Math.random().toString(36).slice(2)}-Pw`);
      await dialog.getByRole("switch", { name: "Address confirmed" }).check();
      await dialog.getByRole("button", { name: "Create user" }).click();

      await expect(page).toHaveURL(/\/users\/[0-9a-f-]{36}$/);
      userId = page.url().split("/").pop();
      expect(await management.user(userId!)).toMatchObject({ email, has_password: true, email_verified: true });
    } finally {
      if (userId !== undefined) await management.deleteUser(userId);
      await management.dispose();
    }
  });
});
