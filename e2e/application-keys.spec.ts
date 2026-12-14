import { expect, test } from "@playwright/test";

import { Management, SEED } from "./clavia";
import { watchForErrors } from "./support";

test.skip(!SEED, "E2E_CLAVIA_SEED names the machine client of the stack; clavia's test/e2e/up.sh writes it.");

/** RFC 7517 Appendix A.1: a public P-256 key. */
const KEY = {
  kty: "EC",
  crv: "P-256",
  kid: "e2e-1",
  x: "MKBCTNIcKUSDii11ySs3526iDZ8AiTo7Tu6KPAqv7D4",
  y: "4Etl6SRW2YiLUrN5vfvVHuhp7x8PxltmWWlbbM4IFyM",
};

test("an operator registers an application's key, requires signed requests, and removes it", async ({ page }) => {
  const errors = watchForErrors(page);
  const management = await Management.connect();
  const app = await management.createWebClient();
  try {
    await page.goto(`applications/${encodeURIComponent(app.clientId)}/signed-requests`);
    await expect(page.getByRole("switch", { name: "Require signed requests" })).toBeDisabled();

    // A new application has none: its keys are registered here.
    await page.getByRole("radio", { name: /^Registered here/ }).check();
    // A private key is refused before it leaves the browser.
    await page.getByLabel("Its keys").fill(JSON.stringify({ ...KEY, d: "not-sent" }));
    await expect(page.getByText(/This is a private key/)).toBeVisible();
    await expect(page.getByRole("button", { name: "Save keys" })).toBeDisabled();

    await page.getByLabel("Its keys").fill(JSON.stringify({ keys: [KEY] }));
    await page.getByRole("button", { name: "Save keys" }).click();
    await expect(page.getByText("Key saved.")).toBeVisible();
    await expect(page.getByRole("cell", { name: "e2e-1" })).toBeVisible();
    await expect(page.getByRole("cell", { name: "EC P-256" })).toBeVisible();

    // Requiring it refuses everything else the application sends: it is confirmed first.
    await page.getByRole("switch", { name: "Require signed requests" }).click();
    await page.getByRole("button", { name: "Save requests" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Require signed requests" }).click();
    await expect(page.getByText("It must sign every authorization request now.")).toBeVisible();
    expect(await management.keysOf(app.clientId)).toMatchObject({
      jwks: { keys: [{ kid: "e2e-1" }] },
      require_signed_request_object: true,
    });

    // Clavia refuses to take the keys of a client that must sign; the refusal is shown.
    await page.getByRole("radio", { name: /^None/ }).check();
    await page.getByRole("button", { name: "Remove its keys" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Remove its keys" }).click();
    await expect(page.getByText(/registers the keys that verify them/)).toBeVisible();
    expect((await management.keysOf(app.clientId)).jwks).not.toBeNull();
    expect(errors).toEqual([]);
  } finally {
    await management.deleteClient(app.clientId);
    await management.dispose();
  }
});
