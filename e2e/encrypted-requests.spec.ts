import { expect, test } from "@playwright/test";

import { Management, SEED } from "./clavia";
import { watchForErrors } from "./support";

test.skip(!SEED, "E2E_CLAVIA_SEED names the machine client of the stack; clavia's test/e2e/up.sh writes it.");

/**
 * Clavia 0.13.0's encrypted requests (RFC 9101 §6.1): the stack's seed made the encryption keys, which the Keys page's
 * Encryption keys tab lists and rotates apart from the signing keys; and an application declares what it encrypts with.
 */
test("the encryption keys are listed, a next one prepared, and rotated apart from the signing keys", async ({
  page,
}) => {
  const errors = watchForErrors(page);
  // The signing keys' count, read from their tab, so that the rotation is seen to leave them alone.
  await page.goto("keys/encryption");
  const tabs = page.getByRole("navigation", { name: "Kinds of key" });
  const signingTab = tabs.getByRole("link", { name: /^Signing keys/ });
  await expect(signingTab).toBeVisible();
  const signingKeys = await signingTab.textContent();

  await expect(page.getByRole("heading", { name: "Encryption keys" })).toBeVisible();
  await expect(page.getByRole("cell", { name: "Active", exact: true })).toBeVisible();
  // The shared stack is kept between runs: there may be a next key already.
  const prepare = page.getByRole("button", { name: "Prepare next key…" });
  if (await prepare.isVisible()) {
    await prepare.click();
    await page
      .getByRole("dialog", { name: "Prepare a next encryption key?" })
      .getByRole("button", { name: "Prepare next key" })
      .click();
  }
  await expect(page.getByRole("cell", { name: "Next", exact: true })).toBeVisible();

  await page.getByRole("button", { name: "Rotate encryption key…" }).click();
  await page
    .getByRole("dialog", { name: "Rotate the encryption key?" })
    .getByRole("button", { name: "Rotate encryption key" })
    .click();

  await expect(page.getByText(/^Encryption key rotated\./)).toBeVisible();
  await expect(page.getByRole("cell", { name: "Retired", exact: true }).first()).toBeVisible();
  // The page is redrawn after the rotation: wait for the tab, never read it once.
  await expect(signingTab).toHaveText(signingKeys ?? "");

  // The audit log lists what was just done, among whatever else is on its first page.
  await page.goto("audit");
  await expect(page.getByRole("heading", { level: 1, name: "Audit log" })).toBeVisible();
  await expect(page.getByRole("cell", { name: "Encryption key rotated" }).first()).toBeVisible();
  // An encryption key's events filter the log too.
  await page.goto("audit?type=encryption_key.rotated");
  await expect(page.getByRole("cell", { name: "Encryption key rotated" }).first()).toBeVisible();
  await expect(page.getByRole("cell", { name: "Signed in" })).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("an operator declares what an application encrypts its requests with, then clears it", async ({ page }) => {
  const errors = watchForErrors(page);
  const management = await Management.connect();
  const app = await management.createWebClient();
  try {
    await page.goto(`applications/${encodeURIComponent(app.clientId)}/signed-requests`);
    const card = page.locator("form").filter({ hasText: "Encryption algorithm" });
    await expect(card.getByLabel("Content encryption")).toBeDisabled();

    await card.getByLabel("Encryption algorithm").selectOption("RSA-OAEP-256");
    await card.getByLabel("Content encryption").selectOption("A256GCM");
    await card.getByRole("button", { name: "Save requests" }).click();

    await expect(page.getByText("Requests saved.")).toBeVisible();
    expect(await management.keysOf(app.clientId)).toMatchObject({
      request_object_encryption_alg: "RSA-OAEP-256",
      request_object_encryption_enc: "A256GCM",
    });

    await card.getByLabel("Encryption algorithm").selectOption("any");
    await card.getByRole("button", { name: "Save requests" }).click();

    // The first save's toast may still be showing: the API says when the second one took.
    await expect
      .poll(async () => management.keysOf(app.clientId))
      .toMatchObject({ request_object_encryption_alg: null, request_object_encryption_enc: null });
    expect(errors).toEqual([]);
  } finally {
    await management.deleteClient(app.clientId);
    await management.dispose();
  }
});
