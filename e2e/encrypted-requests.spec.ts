import { expect, test } from "@playwright/test";

import { Management, SEED } from "./clavia";
import { watchForErrors } from "./support";

test.skip(!SEED, "E2E_CLAVIA_SEED names the machine client of the stack; clavia's test/e2e/up.sh writes it.");

/**
 * Clavia 0.13.0's encrypted requests (RFC 9101 §6.1): the stack's seed made the encryption keys, which the signing keys
 * page lists and rotates apart from the signing keys; and an application declares what it encrypts with.
 */
test("the encryption keys are listed, a next one prepared, and rotated apart from the signing keys", async ({
  page,
}) => {
  const errors = watchForErrors(page);
  await page.goto("signing-keys");

  await expect(page.getByRole("heading", { name: "Encryption keys" })).toBeVisible();
  await expect(page.getByText("Active, clients encrypt to it")).toBeVisible();
  // The shared stack is kept between runs: there may be a next key already.
  const prepare = page.getByRole("button", { name: "Prepare next encryption key" });
  if (await prepare.isVisible()) {
    await prepare.click();
    await page
      .getByRole("alertdialog", { name: "Prepare a next encryption key?" })
      .getByRole("button", { name: "Prepare next encryption key" })
      .click();
  }
  await expect(page.getByText("Next, published").first()).toBeVisible();
  // The signing keys' rows, counted once they are shown, so that the rotation is seen to leave them alone.
  const signingKeyActions = page.getByRole("button", { name: /^Actions for key / });
  await expect(signingKeyActions.first()).toBeVisible();
  const signingKeys = await signingKeyActions.count();

  await page.getByRole("button", { name: "Rotate encryption key" }).click();
  await page
    .getByRole("alertdialog", { name: "Rotate the encryption key?" })
    .getByRole("button", { name: "Rotate encryption key" })
    .click();

  await expect(page.getByText(/^Encryption key rotated\./)).toBeVisible();
  await expect(page.getByText("Retired").first()).toBeVisible();
  // The page is redrawn after the rotation: wait for the table, never read it once.
  await expect(signingKeyActions).toHaveCount(signingKeys);
  expect(errors).toEqual([]);
});

test("an operator declares what an application encrypts its requests with, then clears it", async ({ page }) => {
  const errors = watchForErrors(page);
  const management = await Management.connect();
  const app = await management.createWebClient();
  try {
    await page.goto(`applications/${encodeURIComponent(app.clientId)}/keys`);
    const card = page.locator("form").filter({ hasText: "Encrypted requests" });
    await expect(card.getByRole("combobox", { name: "Content encryption" })).toBeDisabled();

    await card.getByRole("combobox", { name: "Encryption algorithm" }).click();
    await page.getByRole("option", { name: "RSA-OAEP-256" }).click();
    await card.getByRole("combobox", { name: "Content encryption" }).click();
    await page.getByRole("option", { name: "A256GCM", exact: true }).click();
    await card.getByRole("button", { name: "Save encryption" }).click();

    await expect(page.getByText("Saved. An encrypted request made any other way is refused.")).toBeVisible();
    expect(await management.keysOf(app.clientId)).toMatchObject({
      request_object_encryption_alg: "RSA-OAEP-256",
      request_object_encryption_enc: "A256GCM",
    });

    await card.getByRole("combobox", { name: "Encryption algorithm" }).click();
    await page.getByRole("option", { name: "Any Clavia accepts" }).click();
    await card.getByRole("button", { name: "Save encryption" }).click();

    await expect(page.getByText("Saved. It may encrypt its requests any way Clavia accepts.")).toBeVisible();
    expect(await management.keysOf(app.clientId)).toMatchObject({
      request_object_encryption_alg: null,
      request_object_encryption_enc: null,
    });
    expect(errors).toEqual([]);
  } finally {
    await management.deleteClient(app.clientId);
    await management.dispose();
  }
});
