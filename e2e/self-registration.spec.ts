import { expect, test } from "@playwright/test";

import { watchForErrors } from "./support";

// A partner's software registers itself (RFC 7591) with an initial access token the operator issues on the
// Self-registration page. The token is shown once; revoking it stops its registrations at once.
test("an operator issues an access token, sees it once, and revokes it typing its description", async ({ page }) => {
  const errors = watchForErrors(page);
  const description = `e2e partner ${Math.random().toString(36).slice(2, 10)}`;

  await page.goto("self-registration");
  await expect(page.getByRole("heading", { name: "How registration is open" })).toBeVisible();
  // The end-to-end stack opens registration (CLAVIA_CLIENT_REGISTRATION=open), so Clavia publishes the endpoint.
  await expect(page.locator(".cl-facts").getByText(/\/oauth2\/register$/)).toBeVisible();

  // The head's button; on a stack with no token yet, the empty list offers the same one below it.
  await page.getByRole("button", { name: "Issue access token…" }).first().click();
  const form = page.getByRole("dialog", { name: "Issue a registration access token" });
  await form.getByLabel("Description").fill(description);
  await form.getByLabel("Registrations allowed").fill("2");
  await form.getByRole("button", { name: "Issue token" }).click();

  const shown = page.getByRole("dialog", { name: `Token issued for ${description}` });
  await expect(shown).toBeVisible();
  await expect(shown.getByText("It registers up to 2 applications until")).toBeVisible();
  await shown.getByRole("button", { name: "Show" }).click();
  expect((await shown.locator(".cl-secret-value").innerText()).trim()).toMatch(/^[A-Za-z0-9_-]{43}$/);
  await shown.getByLabel("I have stored it somewhere safe").check();
  await shown.getByRole("button", { name: "Done" }).click();
  await expect(shown).toBeHidden();

  const row = page.getByRole("row", { name: new RegExp(description) });
  await expect(row).toContainText("Active");
  await expect(row).toContainText("0 of 2");

  await row.getByRole("button", { name: `Revoke ${description}` }).click();
  const revoke = page.getByRole("dialog", { name: `Revoke “${description}”?` });
  const confirm = revoke.getByRole("button", { name: "Revoke token" });
  await expect(confirm).toBeDisabled();
  await revoke.getByLabel(/to confirm/).fill(description);
  await confirm.click();

  await expect(page.getByText("Token revoked. It registers nothing more.")).toBeVisible();
  await expect(row).toContainText("Revoked");
  expect(errors).toEqual([]);
});
