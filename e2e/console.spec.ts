import { expect, test } from "@playwright/test";

import { EMAIL, signIn, watchForErrors } from "./support";

const SECTIONS = [
  { path: "users", heading: "Users" },
  { path: "organizations", heading: "Organizations" },
  { path: "applications", heading: "Applications" },
  { path: "apis", heading: "APIs" },
  { path: "roles", heading: "Roles" },
  { path: "connections", heading: "Sign-in methods" },
  { path: "self-registration", heading: "Self-registration" },
  { path: "keys", heading: "Keys" },
  { path: "audit", heading: "Audit log" },
  { path: "webhooks", heading: "Webhooks" },
  { path: "tenants", heading: "Tenants" },
  { path: "branding", heading: "Branding" },
  { path: "custom-domains", heading: "Custom domains" },
  { path: "endpoints", heading: "Endpoints" },
  { path: "tools/session", heading: "Your session" },
  { path: "tools/token-inspector", heading: "Token inspector" },
  { path: "tools/try-sign-in", heading: "Try a sign-in" },
];

for (const { path, heading } of SECTIONS) {
  test(`${heading} opens without an error`, async ({ page }) => {
    const errors = watchForErrors(page);

    await page.goto(path);

    await expect(page.getByRole("heading", { level: 1, name: heading })).toBeVisible();
    await expect(
      page.getByRole("navigation", { name: "Sections" }).getByRole("link", { name: heading }),
    ).toHaveAttribute("aria-current", "page");
    expect(errors).toEqual([]);
  });
}

test("the operator finds themselves among the users", async ({ page }) => {
  await page.goto("users");
  await page.getByRole("searchbox").fill(EMAIL);
  await expect(page).toHaveURL(/[?&]q=/);

  await page.getByRole("link", { name: EMAIL }).click();

  await expect(page).toHaveURL(/\/users\/[^/?]+$/);
  await expect(page.getByRole("heading", { level: 1 })).toContainText(EMAIL);
});

test("every tab of the operator's own user page opens, with its card", async ({ page }) => {
  const errors = watchForErrors(page);
  await page.goto("users");
  await page.getByRole("searchbox").fill(EMAIL);
  await expect(page).toHaveURL(/[?&]q=/);
  await page.getByRole("link", { name: EMAIL }).click();
  await expect(page).toHaveURL(/\/users\/[^/?]+$/);
  const user = page.url();

  for (const [tab, card] of [
    ["roles", "Roles"],
    ["sessions", "Browser sessions"],
    ["applications", "Authorized applications"],
    ["passkeys", "Passkeys"],
    ["identities", "Linked accounts"],
    ["activity", "Activity"],
  ]) {
    await page.goto(`${user}/${tab}`);
    await expect(page.getByRole("heading", { level: 2, name: card, exact: true })).toBeVisible();
  }

  // The operator is signed in, so their own sessions are listed, each with its own End… (never pressed here: it
  // would sign them out).
  await page.goto(`${user}/sessions`);
  await expect(page.getByRole("button", { name: /^End session / }).first()).toBeVisible();
  await expect(page.getByRole("button", { name: "End every session…" })).toBeVisible();
  expect(errors).toEqual([]);
});

test("a password pool offers provisioning tokens", async ({ page }) => {
  const errors = watchForErrors(page);

  await page.goto("connections/password");
  await page.getByRole("navigation", { name: "Sections" }).getByRole("link", { name: "Provisioning" }).click();

  await expect(page).toHaveURL(/\/connections\/password\/provisioning$/);
  await expect(page.getByRole("heading", { name: "Directory provisioning" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Issue token…" })).toBeVisible();
  expect(errors).toEqual([]);
});

test("a signing key's certificate is shown, with its fingerprints, and downloads as PEM", async ({ page }) => {
  const errors = watchForErrors(page);
  await page.goto("keys");

  // Every published key but a retired one an operator may revoke offers its certificate; the first will do.
  await page
    .getByRole("button", { name: /^Certificate of key / })
    .first()
    .click();

  const dialog = page.getByRole("dialog", { name: "Signing certificate" });
  await expect(dialog.getByRole("region", { name: "Certificate (PEM)" })).toContainText("-----BEGIN CERTIFICATE-----");
  await expect(dialog.getByText("SHA-1 fingerprint")).toBeVisible();
  await expect(dialog.getByText("SHA-256 fingerprint")).toBeVisible();
  const [file] = await Promise.all([
    page.waitForEvent("download"),
    dialog.getByRole("button", { name: "Download the certificate" }).click(),
  ]);
  expect(file.suggestedFilename()).toMatch(/^[A-Za-z0-9_-]{43}\.pem$/);
  await dialog.getByRole("button", { name: "Close" }).click();
  await expect(dialog).toBeHidden();
  expect(errors).toEqual([]);
});

test("a next signing key is published before it signs", async ({ page }) => {
  const errors = watchForErrors(page);
  await page.goto("keys");

  // The shared stack is kept between runs: it may have a next key already, from an earlier run or a rotation. Wait for
  // the keys first: the posture line and its button render with them, and isVisible() answers at once, without waiting.
  await expect(page.getByRole("cell", { name: "Active", exact: true })).toBeVisible();
  const prepare = page.getByRole("button", { name: "Prepare next key…" });
  if (await prepare.isVisible()) {
    await prepare.click();
    await page
      .getByRole("dialog", { name: "Prepare a next key?" })
      .getByRole("button", { name: "Prepare next key" })
      .click();
  }

  await expect(page.getByRole("cell", { name: "Next", exact: true })).toBeVisible();
  await expect(page.getByText(/^The next key (has been|was) published/)).toBeVisible();
  await expect(page.getByText("There is no next key")).toHaveCount(0);

  // Rotating would retire the active key until a date Clavia gives; the dialog says it, and nothing is rotated here.
  await page.getByRole("button", { name: "Rotate…" }).click();
  const rotate = page.getByRole("dialog", { name: "Rotate the signing key?" });
  await expect(rotate.getByText(/retires: still published until \d{1,2} \w+ \d{4}, it verifies/)).toBeVisible();
  await rotate.getByRole("button", { name: "Cancel" }).click();
  await expect(rotate).toBeHidden();
  expect(errors).toEqual([]);
});

test("the old addresses of the keys and of self-registration lead to the new ones", async ({ page }) => {
  await page.goto("signing-keys");
  await expect(page).toHaveURL(/\/dashboard\/keys$/);

  await page.goto("initial-access-tokens");
  await expect(page).toHaveURL(/\/dashboard\/self-registration$/);
  await expect(page.getByRole("heading", { level: 1, name: "Self-registration" })).toBeVisible();
});

test("the audit log exports as CSV", async ({ page }) => {
  const response = await page.request.get("audit/export?outcome=success");

  expect(response.status()).toBe(200);
  expect(response.headers()["content-type"]).toContain("text/csv");
  expect(response.headers()["content-disposition"]).toContain("audit-log-");
  expect((await response.text()).replace("\uFEFF", "")).toMatch(/^id,occurred_at,type,outcome,/);
});

test("the overview shows the posture first, charts the week's sign-ins, and says what changed", async ({ page }) => {
  const errors = watchForErrors(page);

  await page.goto("./");

  await expect(page.getByRole("heading", { level: 2, name: "Security posture" })).toBeVisible();
  // Every check on demand: the operator the tests share reads them all.
  await page.getByRole("button", { name: /^All checks · \d+$/ }).click();
  await expect(page.getByText(/^Operators must sign in with a second factor|^Operators may sign in/)).toBeVisible();
  // Whether breached passwords are screened, as the Management API reports the server's setting.
  await expect(page.getByText(/^Breached-password screening is off$|^Breached passwords are refused$/)).toBeVisible();

  // The operator signed in with a second factor (the stack's Management API asks for one), so there is a share to give.
  const figures = page.getByRole("region", { name: "Figures" });
  await expect(
    figures.getByRole("link", { name: /^Sign-ins · 24 h/ }).getByText(/^\d{1,3}% with a second factor$/),
  ).toBeVisible();
  await expect(
    figures.getByRole("link", { name: /^People/ }).getByText(/^(?:[\d,]+|No one) joined this week$/),
  ).toBeVisible();
  await expect(page.getByRole("heading", { level: 2, name: "Sign-ins, last 7 days" })).toBeVisible();
  await expect(page.getByRole("table", { name: "Sign-ins and refused sign-ins by day" })).toBeAttached();
  await expect(page.getByRole("heading", { level: 2, name: "What changed recently" })).toBeVisible();
  expect(errors).toEqual([]);
});

test("each figure of the overview opens the set it counts, with its period", async ({ page }) => {
  await page.goto("./");

  await page.getByRole("link", { name: /^Refused sign-ins · 24 h/ }).click();
  await expect(page).toHaveURL(/\/dashboard\/audit\?type=authentication\.failed&period=24h$/);

  await page.goto("./");
  await page.getByRole("link", { name: /^Sign-ins · 24 h/ }).click();
  await expect(page).toHaveURL(/\/dashboard\/audit\?type=authentication\.succeeded&period=24h$/);

  await page.goto("./");
  await page.getByRole("link", { name: /^People/ }).click();
  await expect(page).toHaveURL(/\/dashboard\/users$/);
});

test("the tools' old addresses lead to the new ones", async ({ page }) => {
  await page.goto("tools/jwt");
  await expect(page).toHaveURL(/\/dashboard\/tools\/token-inspector$/);
  await expect(page.getByRole("heading", { level: 1, name: "Token inspector" })).toBeVisible();

  await page.goto("tools/authorization-request");
  await expect(page).toHaveURL(/\/dashboard\/tools\/try-sign-in$/);
  await expect(page.getByRole("heading", { level: 1, name: "Try a sign-in" })).toBeVisible();
});

test("the command menu jumps to a section", async ({ page }) => {
  await page.goto("./");
  await page.keyboard.press("ControlOrMeta+k");

  await page
    .getByRole("dialog")
    .getByRole("option", { name: /Audit log/ })
    .click();

  await expect(page).toHaveURL(/\/dashboard\/audit$/);
});

test("the finder finds the operator by their address, and opens their page", async ({ page }) => {
  const errors = watchForErrors(page);
  await page.goto("./");
  await page.keyboard.press("ControlOrMeta+k");

  const finder = page.getByRole("combobox", { name: /Find a person/ });
  await expect(finder).toBeFocused();
  await finder.fill(EMAIL);
  // The person with exactly this address comes first, so Enter opens them.
  await expect(
    page.getByRole("option", { name: new RegExp(EMAIL.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")) }).first(),
  ).toBeVisible();
  await page.keyboard.press("Enter");

  await expect(page).toHaveURL(/\/dashboard\/users\/[^/?]+$/);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  expect(errors).toEqual([]);
});

test("an unknown page says so", async ({ page }) => {
  await page.goto("users/no-such-user");

  await expect(page.getByText("Not found", { exact: true })).toBeVisible();
});

test.describe("signing out", () => {
  // A fresh session, so signing out does not end the one the other tests share.
  test.use({ storageState: { cookies: [], origins: [] } });

  test("ends the session at Clavia too", async ({ page }) => {
    await signIn(page);

    // Sign out is on the operator's card, in the navigation, always in sight.
    await page.getByRole("button", { name: "Sign out" }).click();

    await expect(page).toHaveURL(/\/dashboard\/signed-out/);
    await page.goto("users");
    await expect(page).toHaveURL(/\/auth\/login/);
  });

  test("can sign back in from the signed-out page", async ({ page }) => {
    await signIn(page);
    await page.getByRole("button", { name: "Sign out" }).click();
    await expect(page).toHaveURL(/\/dashboard\/signed-out/);

    await page.getByRole("link", { name: "Sign in" }).click();

    // Clavia's login page, not the signed-out page with `unknown_attempt`.
    await expect(page).toHaveURL(/\/auth\/login/);
  });
});
