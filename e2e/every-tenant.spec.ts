import { expect, test } from "@playwright/test";

import { Management } from "./clavia";
import { signIn } from "./support";

/** The dashboard as the system tenant's operators reach it, and as `acme`'s do on their own host. */
const SYSTEM = new URL(process.env.E2E_DASHBOARD_URL ?? "https://management.clavia.test/dashboard");
const ACME = new URL(SYSTEM.href.replace("//management.", "//management.acme."));

// One deployment, every tenant on its own host (clavia's docs/design/multi-tenancy-organisations.md §5.7): an operator
// of `acme` signs in with acme's issuer, on acme's pages, and administers acme alone; a session of acme's means nothing
// on the system tenant's host.
test.describe("the dashboard of every tenant", () => {
  // Nobody signed in: the sign-in this test is about is acme's.
  test.use({ storageState: { cookies: [], origins: [] } });

  test("an operator of acme administers acme on its own host, and its session opens nothing elsewhere", async ({
    page,
    context,
  }) => {
    const [acme, system] = await Promise.all([Management.connect("acme"), Management.connect()]);
    const operator = await acme.createOperator();
    // A person in each tenant: acme's list shows acme's alone.
    const [inAcme] = await acme.createUsers(1);
    const [inSystem] = await system.createUsers(1);
    const marker = async (management: Management, id: string | undefined) => (await management.user(id ?? "")).email;
    const [acmeEmail, systemEmail] = [await marker(acme, inAcme), await marker(system, inSystem)];

    try {
      await signIn(page, ACME.href, operator);

      // Signed in with acme's issuer, back on acme's host.
      expect(new URL(page.url()).host).toBe(ACME.host);
      await page.goto(new URL(`${ACME.pathname}/users?q=${encodeURIComponent(acmeEmail)}`, ACME).href);
      await expect(page.getByRole("row").filter({ hasText: acmeEmail })).toHaveCount(1);
      await page.goto(new URL(`${ACME.pathname}/users?q=${encodeURIComponent(systemEmail)}`, ACME).href);
      // Searched for, and found nowhere: the page says so, repeating the address, and lists nobody.
      await expect(page.getByRole("heading", { name: "No match" })).toBeVisible();
      await expect(page.getByRole("row").filter({ hasText: systemEmail })).toHaveCount(0);

      // Acme's session handle, carried by hand to the system tenant's host, is no session there: sign in again.
      const handle = (await context.cookies(ACME.href)).find((cookie) => cookie.name === "__Host-clavia_session");
      expect(handle?.value).toMatch(/^[A-Za-z0-9_-]{43}$/);
      await context.addCookies([
        { name: "__Host-clavia_session", value: handle?.value ?? "", url: SYSTEM.origin, secure: true, httpOnly: true },
      ]);
      await page.goto(SYSTEM.href);
      await expect(page).toHaveURL((url) => url.host === SYSTEM.host.replace(/^management\./, "auth."));
      // Acme's own session is untouched.
      await page.goto(ACME.href);
      await expect(page).toHaveURL((url) => url.host === ACME.host);
    } finally {
      await acme.deleteUser(operator.id).catch(() => undefined);
      await acme.deleteUser(inAcme ?? "").catch(() => undefined);
      await system.deleteUser(inSystem ?? "").catch(() => undefined);
      await Promise.all([acme.dispose(), system.dispose()]);
    }
  });
});
