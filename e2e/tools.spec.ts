import { expect, test } from "@playwright/test";

import { watchForErrors } from "./support";

const encode = (value: unknown) => Buffer.from(JSON.stringify(value)).toString("base64url");

test("your session describes the operator's token, and shows it only when asked", async ({ page }) => {
  const errors = watchForErrors(page);
  await page.goto("tools/session");

  await expect(page.getByRole("heading", { level: 2, name: "This session" })).toBeVisible();
  await expect(page.getByText("read:users", { exact: true }).first()).toBeAttached();
  await expect(page.getByText("Anyone holding this token can act as you until it expires")).toBeVisible();
  // The token itself is not in the page until the operator asks for it, whatever its form.
  const before = await page.content();
  await page.getByRole("button", { name: "Reveal token" }).click();
  const token =
    (await page
      .locator("code.cl-token-code")
      .filter({ hasText: /\S{20,}/ })
      .first()
      .textContent()) ?? "";

  expect(token.length).toBeGreaterThan(20);
  expect(before).not.toContain(token);
  await page.getByRole("button", { name: "Hide" }).click();
  await expect(page.getByRole("button", { name: "Reveal token" })).toBeVisible();
  expect(errors).toEqual([]);
});

test("the token inspector reads a pasted token, and says when it cannot", async ({ page }) => {
  const errors = watchForErrors(page);
  await page.goto("tools/token-inspector");
  const exp = Math.floor(Date.now() / 1000) - 60;
  const token = `${encode({ alg: "HS256", typ: "JWT" })}.${encode({ sub: "e2e", exp, tenant: "acme" })}.c2ln`;

  await page.getByLabel("Encoded token").fill(token);

  await expect(page.getByRole("cell", { name: "tenant", exact: true })).toBeVisible();
  await expect(page.getByRole("cell", { name: "acme", exact: true })).toBeVisible();
  await expect(page.getByText("Expired", { exact: true })).toBeVisible();
  await expect(page.getByRole("cell", { name: "Subject: whom it is about" })).toBeVisible();

  await page.getByLabel("Encoded token").fill("not a token");

  await expect(page.getByText("This is not a JWT")).toBeVisible();
  expect(errors).toEqual([]);
});

test("the token inspector builds a signed token and reads it", async ({ page }) => {
  const errors = watchForErrors(page);
  await page.goto("tools/token-inspector");

  await page.getByRole("button", { name: "Build a token" }).click();
  await expect(page).toHaveURL(/[?&]mode=build/);
  await page.getByLabel("Secret").fill("a secret long enough for HS256, 32+");
  await page.getByLabel("Subject (sub)").fill("e2e-builder");
  await page.getByLabel("Email (optional)", { exact: true }).fill("builder@example.com");
  await page.getByRole("button", { name: "Build token" }).click();

  // Built, it is read at once.
  await expect(page.getByRole("button", { name: "Read a token" })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByLabel("Encoded token")).toHaveValue(/^eyJ[\w-]+\.eyJ[\w-]+\.[\w-]+$/);
  await expect(page.getByRole("cell", { name: "e2e-builder", exact: true })).toBeVisible();
  await expect(page.getByText("Valid now", { exact: true })).toBeVisible();

  await page.getByRole("button", { name: "Build a token" }).click();
  await page.getByLabel("Algorithm (alg)").selectOption("ES256");
  await page.getByRole("button", { name: "Build token" }).click();

  // In the header read back; the public key shown beside it names its algorithm too.
  await expect(page.getByRole("definition").filter({ hasText: /^ES256$/ })).toBeVisible();
  await expect(page.getByRole("heading", { level: 2, name: "Public key (JWK)" })).toBeVisible();
  expect(errors).toEqual([]);
});

test("try a sign-in builds a request Clavia takes", async ({ page, context }) => {
  const errors = watchForErrors(page);
  await page.goto("tools/try-sign-in");

  await page.getByLabel("Prompt").selectOption("login");
  const address = page.locator("pre.cl-code").filter({ hasText: "/oauth2/authorize?" }).first();
  await expect(address).toContainText("code_challenge_method=S256");
  await expect(address).toContainText("prompt=login");

  const clavia = await context.newPage();
  await clavia.goto((await address.textContent()) ?? "");

  // Clavia took the request: it holds it and asks who is signing in, rather than showing an error at
  // /oauth2/authorize. Found by its address, not its heading's words, which Clavia rewords and translates.
  await expect(clavia).toHaveURL(/\/auth\/login\?/);
  await clavia.close();

  await page
    .getByLabel("Callback URL")
    .fill("https://evil.test/callback?code=abc&state=other&iss=https%3A%2F%2Fauth.example");
  await expect(page.getByText("This response does not match the request")).toBeVisible();
  await expect(page.locator("pre.cl-code").filter({ hasText: "grant_type=authorization_code" })).toContainText(
    "code=abc",
  );
  expect(errors).toEqual([]);
});
