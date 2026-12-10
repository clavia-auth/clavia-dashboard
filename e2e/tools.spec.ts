import { expect, test } from "@playwright/test";

import { watchForErrors } from "./support";

const encode = (value: unknown) => Buffer.from(JSON.stringify(value)).toString("base64url");

test("the session tool decodes the operator's token, and shows it only when asked", async ({ page }) => {
  const errors = watchForErrors(page);
  await page.goto("tools/session");

  const payload = page.locator("pre").nth(1);
  await expect(payload).toContainText('"aud"');
  await expect(payload).toContainText("read:users");
  // The compact token is not in the page until the operator asks for it.
  expect(await page.content()).not.toMatch(/eyJ[\w-]+\.eyJ[\w-]+\.[\w-]+/);

  await page.getByRole("button", { name: "Reveal token" }).click();

  await expect(page.getByText(/^eyJ/)).toBeVisible();
  await page.getByRole("button", { name: "Hide" }).click();
  await expect(page.getByRole("button", { name: "Reveal token" })).toBeVisible();
  expect(errors).toEqual([]);
});

test("the JWT tool decodes a pasted token, and says when it cannot", async ({ page }) => {
  const errors = watchForErrors(page);
  await page.goto("tools/jwt");
  const exp = Math.floor(Date.now() / 1000) - 60;
  const token = `${encode({ alg: "HS256", typ: "JWT" })}.${encode({ sub: "e2e", exp, tenant: "acme" })}.c2ln`;

  await page.getByLabel("Encoded token").fill(token);

  await expect(page.getByText('"tenant": "acme"')).toBeVisible();
  await expect(page.getByText("Expired", { exact: true })).toBeVisible();
  await page.getByRole("tab", { name: "Claims" }).click();
  await expect(page.getByRole("cell", { name: "Subject: whom it is about" })).toBeVisible();

  await page.getByLabel("Encoded token").fill("not a token");

  await expect(page.getByText("This is not a JWT")).toBeVisible();
  expect(errors).toEqual([]);
});
