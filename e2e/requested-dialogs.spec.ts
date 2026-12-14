import { expect, type Page, test } from "@playwright/test";

import { Management, SEED } from "./clavia";
import { watchForErrors } from "./support";

test.skip(!SEED, "E2E_CLAVIA_SEED names the machine client of the stack; clavia's test/e2e/up.sh writes it.");

/**
 * The requests for a page's React Server Components payload the router makes from now on: a navigation or a refresh
 * asks with `RSC: 1` (and an `_rsc` parameter). A prefetch of a link in sight is left out: it is not the page asking
 * for itself again.
 */
function pageRequests(page: Page): string[] {
  const requests: string[] = [];
  page.on("request", (request) => {
    const headers = request.headers();
    const rsc = headers["rsc"] === "1" || new URL(request.url()).searchParams.has("_rsc");
    if (rsc && headers["next-router-prefetch"] === undefined) requests.push(request.url());
  });

  return requests;
}

const escaped = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// A confirmation asked for by the address (`?do=…`) closes in place: the address loses `do`, the server is not asked
// for the page again, and the history gains no entry (clavia-auth/clavia-dashboard#197).
test("a confirmation the address asked for closes without a round trip, and opens again", async ({ page }) => {
  const errors = watchForErrors(page);
  const management = await Management.connect();
  const [userId] = await management.createUsers(1);
  try {
    const { email } = await management.user(userId);
    const finderAction = async () => {
      await page.keyboard.press("ControlOrMeta+k");
      await page.getByRole("combobox", { name: /Find a person/ }).fill(email);
      await page.getByRole("option", { name: new RegExp(`^Deactivate ${escaped(email)}`) }).click();
    };
    const requested = new RegExp(`/users/${userId}\\?do=deactivate$`);
    const closed = new RegExp(`/users/${userId}$`);
    const deactivate = page.getByRole("dialog", { name: /^Deactivate .+\?$/ });
    const invitation = page.getByRole("dialog", { name: /^Invite .+ to choose a password\?$/ });

    // The finder's action is a link to the person's page, asking it for the confirmation.
    await page.goto("./");
    await finderAction();
    await expect(page).toHaveURL(requested);
    await expect(deactivate).toBeVisible();

    const fetched = pageRequests(page);
    const entries = await page.evaluate(() => window.history.length);
    await deactivate.getByRole("button", { name: "Cancel" }).click();
    await expect(deactivate).toBeHidden();
    await expect(page).toHaveURL(closed);

    // The Password card asks for its confirmation the same way, in place: twice in a row, each closed in place.
    for (let time = 0; time < 2; time++) {
      await page.getByRole("button", { name: "Send an invitation…" }).click();
      await expect(invitation).toBeVisible();
      await expect(page).toHaveURL(new RegExp(`/users/${userId}\\?do=password-link$`));
      await invitation.getByRole("button", { name: "Cancel" }).click();
      await expect(invitation).toBeHidden();
      await expect(page).toHaveURL(closed);
    }

    expect(fetched).toEqual([]);
    expect(await page.evaluate(() => window.history.length)).toBe(entries);

    // Once closed, the finder's action opens it again.
    await finderAction();
    await expect(page).toHaveURL(requested);
    await expect(deactivate).toBeVisible();
    await deactivate.getByRole("button", { name: "Cancel" }).click();
    await expect(deactivate).toBeHidden();
    await expect(page).toHaveURL(closed);
    expect(errors).toEqual([]);
  } finally {
    await management.deleteUsers([userId]);
    await management.dispose();
  }
});
