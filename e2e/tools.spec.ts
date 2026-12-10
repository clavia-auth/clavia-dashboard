import { expect, test } from "@playwright/test";

import { watchForErrors } from "./support";

const encode = (value: unknown) => Buffer.from(JSON.stringify(value)).toString("base64url");

test("the session tool describes the operator's token, and shows it only when asked", async ({ page }) => {
  const errors = watchForErrors(page);
  await page.goto("tools/session");

  await expect(page.getByText("This session", { exact: true })).toBeVisible();
  await expect(page.getByText("read:users", { exact: true }).first()).toBeVisible();
  // The token itself is not in the page until the operator asks for it, whatever its form.
  const before = await page.content();
  await page.getByRole("button", { name: "Reveal token" }).click();
  const token =
    (await page
      .locator("code")
      .filter({ hasText: /\S{20,}/ })
      .first()
      .textContent()) ?? "";

  expect(token.length).toBeGreaterThan(20);
  expect(before).not.toContain(token);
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

test("the JWT tool builds a signed token and decodes it", async ({ page }) => {
  const errors = watchForErrors(page);
  await page.goto("tools/jwt");

  await page.getByLabel("Secret").fill("a secret long enough for HS256, 32+");
  await page.getByLabel("Subject (sub)").fill("e2e-builder");
  await page.getByLabel("Email", { exact: true }).fill("builder@example.com");
  await page.getByRole("button", { name: "Build token" }).click();

  await expect(page.getByLabel("Encoded token")).toHaveValue(/^eyJ[\w-]+\.eyJ[\w-]+\.[\w-]+$/);
  await expect(page.getByText('"sub": "e2e-builder"')).toBeVisible();
  await expect(page.getByText("Valid now", { exact: true })).toBeVisible();

  await page.getByLabel("Algorithm (alg)").click();
  await page.getByRole("option", { name: /ES256/ }).click();
  await page.getByRole("button", { name: "Build token" }).click();

  // In the decoded header; the public key shown beside it names its algorithm too.
  await expect(page.locator("pre").filter({ hasText: '"typ": "JWT"' })).toContainText('"alg": "ES256"');
  await expect(page.getByText("Public key (JWK)")).toBeVisible();
  expect(errors).toEqual([]);
});

test("the authorization request tool builds a request Clavia takes", async ({ page, context }) => {
  const errors = watchForErrors(page);
  await page.goto("tools/authorization-request");

  await page.getByLabel("Prompt").click();
  await page.getByRole("option", { name: "login", exact: true }).click();
  const address = page.locator("code").filter({ hasText: "/oauth2/authorize?" }).first();
  await expect(address).toContainText("code_challenge_method=S256");
  await expect(address).toContainText("prompt=login");

  const clavia = await context.newPage();
  await clavia.goto((await address.textContent()) ?? "");

  // Clavia took the request: it asks who is signing in, rather than showing an error.
  await expect(clavia.getByRole("heading", { level: 1, name: "Sign in" })).toBeVisible();
  await clavia.close();

  await page
    .getByLabel("Redeem the code")
    .fill("https://evil.test/callback?code=abc&state=other&iss=https%3A%2F%2Fauth.example");
  await expect(page.getByText("This response does not match the request")).toBeVisible();
  await expect(page.locator("code").filter({ hasText: "grant_type=authorization_code" })).toContainText("code=abc");
  expect(errors).toEqual([]);
});
