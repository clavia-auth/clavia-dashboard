import { expect, type Page, test } from "@playwright/test";

import { Management, SEED } from "./clavia";
import { watchForErrors } from "./support";

// At a phone's width (#86) no console page scrolls sideways, and Find anything stays one tap away.
test.use({ viewport: { width: 390, height: 844 } });

const PAGES = [
  "./",
  "users",
  "applications",
  "apis",
  "roles",
  "connections",
  "self-registration",
  "keys",
  "keys/encryption",
  "keys/saml",
  "audit",
  "webhooks",
  "endpoints",
  "tools/token-inspector",
  "tools/token-inspector?mode=build",
  "tools/try-sign-in",
  "tools/session",
];

/**
 * Waits for the page and what it streams, then checks that nothing is wider than the window; on failure, names
 * the elements whose right edge lies past it outside anything that scrolls or clips them, the widest first.
 */
async function expectNoSidewaysScroll(page: Page): Promise<void> {
  await expect(page.getByRole("heading", { level: 1 }).first()).toBeVisible();
  await page.waitForLoadState("networkidle");

  const { scrollWidth, innerWidth, past } = await page.evaluate(() => {
    const width = window.innerWidth;
    const clipped = (element: Element) => {
      for (let parent = element.parentElement; parent !== null; parent = parent.parentElement) {
        if (parent === document.body || parent === document.documentElement) return false;
        if (getComputedStyle(parent).overflowX !== "visible") return true;
      }
      return false;
    };
    const past = [...document.body.querySelectorAll("*")]
      .map((element) => ({ element, right: element.getBoundingClientRect().right }))
      .filter(({ element, right }) => right > width + 0.5 && !clipped(element))
      .sort((a, b) => b.right - a.right)
      .slice(0, 5)
      .map(({ element, right }) => `${element.tagName.toLowerCase()}.${element.className} (to ${Math.round(right)}px)`);

    return { scrollWidth: document.documentElement.scrollWidth, innerWidth: width, past };
  });

  expect(scrollWidth, `wider than the window: ${past.join(", ")}`).toBeLessThanOrEqual(innerWidth);
}

for (const path of PAGES) {
  test(`${path === "./" ? "the overview" : path} does not scroll sideways at a phone's width`, async ({ page }) => {
    const errors = watchForErrors(page);

    await page.goto(path);

    await expectNoSidewaysScroll(page);
    expect(errors).toEqual([]);
  });
}

test("Find anything is in sight and named at a phone's width, and opens the finder", async ({ page }) => {
  await page.goto("users");

  const find = page.getByRole("button", { name: "Find anything" });
  await expect(find).toBeVisible();
  await find.click();

  await expect(page.getByRole("combobox", { name: /Find a person/ })).toBeFocused();
});

test("the sections behind Menu do not scroll sideways at a phone's width", async ({ page }) => {
  await page.goto("users");
  await page.getByRole("button", { name: "Menu" }).click();

  await expect(page.getByRole("navigation", { name: "Sections" })).toBeVisible();
  await expectNoSidewaysScroll(page);
});

// An API's pages, where the overflow was first seen: every tab of an API (#155), its authorization's included.
test.describe("an API's tabs at a phone's width", () => {
  test.skip(!SEED, "E2E_CLAVIA_SEED names the stack's machine client, which makes the API.");

  let management: Management;
  let apiId: string;

  test.beforeAll(async () => {
    management = await Management.connect();
    apiId = await management.createApi(["read:reports"]);
  });

  test.afterAll(async () => {
    await management?.deleteApi(apiId);
    await management?.dispose();
  });

  for (const tab of ["", "/permissions", "/applications", "/user-access", "/claims", "/authorization", "/activity"]) {
    test(`${tab === "" ? "settings" : tab.slice(1)} does not scroll sideways`, async ({ page }) => {
      await page.goto(`apis/${apiId}${tab}`);

      await expectNoSidewaysScroll(page);
    });
  }
});
