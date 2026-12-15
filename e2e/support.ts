import { expect, type Locator, type Page } from "@playwright/test";

import { answer, remember } from "./second-factor";
import { totp } from "./totp";

export const EMAIL = process.env.E2E_EMAIL ?? "dev@clavia.test";
const PASSWORD = process.env.E2E_PASSWORD ?? "devpassword";

/** Someone who signs in to the dashboard. */
export type Operator = { email: string; password: string };

/** The operator `seed-dev` made, whom most tests are. */
export const OPERATOR: Operator = { email: EMAIL, password: PASSWORD };

/**
 * One of Clavia's forms, by where it goes. The suite finds Clavia's pages by what Clavia keeps stable, which its
 * own scripts and end-to-end scenarios read too: a form's action, a field's name, its `data-` attributes. Never
 * by their words, which Clavia rewords and translates: a page reworded broke every run once
 * (clavia-auth/clavia#433), with nothing wrong in the dashboard.
 */
function claviaForm(page: Page, action: string): Locator {
  return page.locator(`form[action="${action}"]`);
}

/**
 * Goes to the dashboard, signs in on Clavia's login page, and takes what Clavia asks next: its consent, a
 * second factor to set up (the first time) or to answer (every time after), until the dashboard is open.
 */
export async function signIn(page: Page, path = "./", operator: Operator = OPERATOR): Promise<void> {
  await page.goto(path);
  await expect(page).toHaveURL(/\/auth\/login/);

  // The password form's one button: the passkey's and the emailed sign-in's are outside it.
  const login = claviaForm(page, "/auth/login");
  await login.locator('input[name="email"]').fill(operator.email);
  await login.locator('input[name="password"]').fill(operator.password);
  await login.locator('button[type="submit"]').click();

  await takeWhatClaviaAsks(page, operator);
}

/**
 * Takes what Clavia asks of someone it has the password of or a session for, until the dashboard is open
 * again: its consent, a second factor to set up (the first time) or to answer (every time after), a passkey to
 * make and then use when the sign-in needs one (with a virtual authenticator, `addVirtualAuthenticator`), or one
 * offered, declined. A step-up (RFC 9470) is this alone, with no password: Clavia raises the session.
 */
export async function takeWhatClaviaAsks(page: Page, operator: Operator = OPERATOR): Promise<void> {
  for (let step = 0; step < 8; step++) {
    await page.waitForURL((url) => /^\/(dashboard(\/|$)|auth\/(consent|mfa|passkeys))/.test(url.pathname));
    const { pathname } = new URL(page.url());
    if (pathname.startsWith("/dashboard")) return;

    if (pathname.startsWith("/auth/passkeys")) {
      await passkey(page);
    } else if (pathname.startsWith("/auth/consent")) {
      // One form, two buttons: the decision is the value of the one pressed.
      await claviaForm(page, "/auth/consent").locator('button[name="decision"][value="allow"]').click();
    } else if (pathname.startsWith("/auth/mfa/enroll")) {
      await enrol(page, operator);
    } else {
      // The challenge: a passkey when the sign-in needs one (the browser's authenticator answers), a code otherwise.
      // The passkey's button is hidden until Clavia's script finds a browser that can use one (`passkeys.js`).
      const usePasskey = claviaForm(page, "/auth/mfa/passkey").locator("button[data-webauthn-start]");
      // The app's code; a recovery code answers in the same field.
      const challenge = claviaForm(page, "/auth/mfa");
      const code = challenge.locator('input[name="code"]');
      await expect(usePasskey.or(code).first()).toBeVisible();
      if (await usePasskey.isVisible()) {
        const from = page.url();
        await usePasskey.click();
        await page.waitForURL((url) => url.href !== from);
      } else {
        await code.fill(answer(operator.email));
        await challenge.locator('button[type="submit"]').click();
      }
    }
  }

  throw new Error(`Still on ${page.url()} after eight steps of signing in.`);
}

/**
 * Clavia's passkey pages on the way to the dashboard, told apart by where their forms go: where the browser makes
 * a passkey, the ceremony's button, shown by Clavia's script (the authenticator answers); a page that goes on to
 * the application (an offer, declined, or the recovery codes of a first passkey) is passed; and a passkey the
 * sign-in needs is started.
 */
async function passkey(page: Page): Promise<void> {
  const from = page.url();
  const goOn = claviaForm(page, "/auth/mfa/enroll/continue");
  if (new URL(from).pathname === "/auth/passkeys/new") {
    const create = page.locator("form[data-webauthn-create] button[data-webauthn-start]");
    await expect(create).toBeVisible();
    await create.click();
  } else if ((await goOn.count()) > 0) {
    // The recovery codes of a first passkey ask for their box to be ticked first; an offer declined has none.
    const saved = goOn.locator('input[type="checkbox"]');
    if ((await saved.count()) > 0) await saved.check();
    await goOn.locator('button[type="submit"]').click();
  } else {
    await claviaForm(page, "/auth/passkeys/new").locator('button[type="submit"]').click();
  }
  await page.waitForURL((url) => url.href !== from);
}

/**
 * A platform authenticator in the browser, as a phone's or a laptop's, that answers every passkey ceremony
 * with the person verified (Chrome DevTools Protocol's WebAuthn domain): Chromium only.
 */
export async function addVirtualAuthenticator(page: Page): Promise<void> {
  const session = await page.context().newCDPSession(page);
  await session.send("WebAuthn.enable");
  await session.send("WebAuthn.addVirtualAuthenticator", {
    options: {
      protocol: "ctap2",
      transport: "internal",
      hasResidentKey: true,
      hasUserVerification: true,
      isUserVerified: true,
      automaticPresenceSimulation: true,
    },
  });
}

/**
 * Sets up an authenticator app, and keeps its key and the recovery codes Clavia shows once. On the way, Clavia
 * first shows the factors that can be set up; the app's card is the form that goes to `/auth/mfa/enroll`.
 */
async function enrol(page: Page, operator: Operator): Promise<void> {
  const start = claviaForm(page, "/auth/mfa/enroll").locator('button[type="submit"]');
  if (await start.isVisible()) {
    await start.click();
  }

  // The key, printed whole as it is copied (`<p class="secret">`), then the code that proves the app holds it.
  const secret = (await page.locator("p.secret").innerText()).trim();
  const confirm = claviaForm(page, "/auth/mfa/enroll/confirm");
  await confirm.locator('input[name="code"]').fill(totp(secret));
  await confirm.locator('button[type="submit"]').click();

  // The codes are the list Clavia's script reads to copy or download them; each item is a code and nothing else.
  const codes = page.locator("[data-codes] li");
  await expect(codes.first()).toBeVisible();
  const recoveryCodes = await codes.allInnerTexts();
  remember(operator.email, { secret, recoveryCodes: recoveryCodes.map((code) => code.trim()) });
  // The box is ticked before going on: the browser asks for it (`required`). On the way to the dashboard, the
  // form goes back to the request Clavia holds.
  const goOn = claviaForm(page, "/auth/mfa/enroll/continue");
  await goOn.locator('input[type="checkbox"]').check();
  await goOn.locator('button[type="submit"]').click();
}

/** Collects what the browser reports as broken while a test runs. */
export function watchForErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });

  return errors;
}
