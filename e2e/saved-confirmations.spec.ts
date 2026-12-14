import { expect, type Page, test } from "@playwright/test";

import { Management, SEED } from "./clavia";
import { watchForErrors } from "./support";

test.skip(!SEED, "E2E_CLAVIA_SEED names the machine client of the stack; clavia's test/e2e/up.sh writes it.");

/**
 * The forms here start again from what Clavia holds once it changes, and the refreshed page comes back in the same
 * render as the save's outcome: each must still say the save went through (clavia-auth/clavia-dashboard#183).
 */
async function confirmed(page: Page, message: RegExp): Promise<void> {
  // The newest toast comes first.
  await expect(page.locator("[data-sonner-toast]").first()).toHaveText(message);
}

test("saving a user's application metadata says so", async ({ page }) => {
  const errors = watchForErrors(page);
  const management = await Management.connect();
  const [userId] = await management.createUsers(1);
  try {
    await page.goto(`users/${userId}`);
    await page.getByRole("button", { name: "Add a field" }).click();
    await page.getByRole("textbox", { name: "Key 1", exact: true }).fill("plan");
    await page.getByRole("textbox", { name: "Value of plan" }).fill("gold");
    await page.getByRole("button", { name: "Save metadata" }).click();

    await confirmed(page, /^Application metadata saved\./);
    // The fields start again from what Clavia holds: nothing is left to save.
    await expect(page.getByRole("textbox", { name: "Value of plan" })).toHaveValue("gold");
    await expect(page.getByRole("button", { name: "Save metadata" })).toBeDisabled();
    expect(errors).toEqual([]);
  } finally {
    await management.deleteUsers([userId]);
    await management.dispose();
  }
});

test("saving an API's custom claims says so", async ({ page }) => {
  const errors = watchForErrors(page);
  const management = await Management.connect();
  const apiId = await management.createApi();
  try {
    await page.goto(`apis/${apiId}/claims`);
    await page.getByRole("button", { name: "Add a claim", exact: true }).click();
    await page.getByRole("textbox", { name: "Claim 1 name" }).fill("tenant");
    await page.getByRole("textbox", { name: "Claim 1 metadata path" }).fill("tenant");
    await page.getByRole("button", { name: "Save claims" }).click();

    await confirmed(page, /^Claims saved\./);
    await expect(page.getByRole("textbox", { name: "Claim 1 name" })).toHaveValue("tenant");
    await expect(page.getByRole("button", { name: "Save claims" })).toBeDisabled();
    expect(errors).toEqual([]);
  } finally {
    await management.deleteApi(apiId);
    await management.dispose();
  }
});

test("saving an application's custom claims says so", async ({ page }) => {
  const errors = watchForErrors(page);
  const management = await Management.connect();
  const app = await management.createWebClient();
  try {
    await page.goto(`applications/${encodeURIComponent(app.clientId)}/claims`);
    await page.getByRole("button", { name: /^Add a claim/ }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("Name", { exact: true }).fill("tenant");
    await dialog.getByLabel("Key in the application metadata").fill("tenant");
    await dialog.getByRole("button", { name: "Add the claim" }).click();
    await page.getByRole("button", { name: "Save claims" }).click();

    await confirmed(page, /^Claims saved\./);
    await expect(page.getByRole("button", { name: "Edit tenant" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Save claims" })).toBeDisabled();
    expect(errors).toEqual([]);
  } finally {
    await management.deleteClient(app.clientId);
    await management.dispose();
  }
});

test("saving the sign-in methods an application offers says so", async ({ page }) => {
  const errors = watchForErrors(page);
  const management = await Management.connect();
  const app = await management.createWebClient();
  try {
    await management.setConnections(app.clientId, ["password"]);
    await page.goto(`applications/${encodeURIComponent(app.clientId)}/connections`);
    const email = page.getByRole("switch", { name: "Offer Email", exact: true });
    await expect(email).not.toBeChecked();
    await email.click();
    // Offering one more takes nothing away: it is saved without a confirmation.
    await page.getByRole("button", { name: "Save sign-in methods" }).click();

    await confirmed(page, /^Sign-in methods saved\./);
    await expect(email).toBeChecked();
    await expect(page.getByRole("button", { name: "Save sign-in methods" })).toBeDisabled();
    expect(errors).toEqual([]);
  } finally {
    await management.deleteClient(app.clientId);
    await management.dispose();
  }
});
