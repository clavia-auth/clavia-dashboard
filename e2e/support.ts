import { expect, type Page } from "@playwright/test";

import { answer, remember } from "./second-factor";
import { totp } from "./totp";

export const EMAIL = process.env.E2E_EMAIL ?? "dev@clavia.test";
const PASSWORD = process.env.E2E_PASSWORD ?? "devpassword";

/** Someone who signs in to the dashboard. */
export type Operator = { email: string; password: string };

/** The operator `seed-dev` made, whom most tests are. */
export const OPERATOR: Operator = { email: EMAIL, password: PASSWORD };

/**
 * Goes to the dashboard, signs in on Clavia's login page, and takes what Clavia asks next: its consent, a
 * second factor to set up (the first time) or to answer (every time after), until the dashboard is open.
 */
export async function signIn(page: Page, path = "./", operator: Operator = OPERATOR): Promise<void> {
  await page.goto(path);
  await expect(page).toHaveURL(/\/auth\/login/);

  await page.getByLabel("Email").fill(operator.email);
  await page.getByLabel("Password").fill(operator.password);
  // Not just "Sign in": the page has a "Sign in with a passkey" button too.
  await page.getByRole("button", { name: "Sign in", exact: true }).click();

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
      await page.getByRole("button", { name: /^(allow|accept)$/i }).click();
    } else if (pathname.startsWith("/auth/mfa/enroll")) {
      await enrol(page, operator);
    } else {
      // The challenge: a passkey when the sign-in needs one (the browser's authenticator answers), a code otherwise.
      const usePasskey = page.getByRole("button", { name: /^Use (a|my) passkey$/ });
      // "Six-digit code" on the challenge: a recovery code answers in the same field.
      const code = page.getByRole("textbox", { name: /code$/i });
      await expect(usePasskey.or(code).first()).toBeVisible();
      if (await usePasskey.isVisible()) {
        const from = page.url();
        await usePasskey.click();
        await page.waitForURL((url) => url.href !== from);
      } else {
        await code.fill(answer(operator.email));
        await page.getByRole("button", { name: "Continue" }).click();
      }
    }
  }

  throw new Error(`Still on ${page.url()} after eight steps of signing in.`);
}

/**
 * Clavia's passkey pages on the way to the dashboard, told apart by where their forms go, since their buttons are
 * shown by a script: where the browser makes a passkey, "Create passkey" (the authenticator answers); a page that
 * goes on to the application (an offer, declined, or the recovery codes of a first passkey) is passed; and a
 * passkey the sign-in needs is started.
 */
async function passkey(page: Page): Promise<void> {
  const from = page.url();
  const goOn = page.locator('form[action="/auth/mfa/enroll/continue"] button');
  if (new URL(from).pathname === "/auth/passkeys/new") {
    const create = page.getByRole("button", { name: "Create passkey" });
    await expect(create).toBeVisible();
    await create.click();
  } else if ((await goOn.count()) > 0) {
    // The recovery codes of a first passkey ask for their box to be ticked first; an offer declined has none.
    const saved = page.locator('form[action="/auth/mfa/enroll/continue"] input[type="checkbox"]');
    if ((await saved.count()) > 0) await saved.check();
    await goOn.click();
  } else {
    await page.locator('form[action="/auth/passkeys/new"] button').click();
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

/** Sets up an authenticator app, and keeps its key and the recovery codes Clavia shows once. */
async function enrol(page: Page, operator: Operator): Promise<void> {
  const start = page.getByRole("button", { name: "Set up an authenticator app" });
  if (await start.isVisible()) {
    await start.click();
  }

  const secret = (await page.getByText(/^[A-Z2-7]{16,}$/).innerText()).trim();
  await page.getByRole("textbox").fill(totp(secret));
  await page.getByRole("button", { name: "Turn on" }).click();

  await expect(page.getByRole("heading", { level: 1, name: "Save your recovery codes" })).toBeVisible();
  // The codes are the list Clavia's script reads to copy or download them; each item is a code and nothing else.
  const recoveryCodes = await page.locator("[data-codes] li").allInnerTexts();
  remember(operator.email, { secret, recoveryCodes: recoveryCodes.map((code) => code.trim()) });
  // The box is ticked before going on: the browser asks for it (`required`).
  await page.getByLabel("I have saved them somewhere safe").check();
  await page.getByRole("button", { name: /^(Continue|Done)/ }).click();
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
