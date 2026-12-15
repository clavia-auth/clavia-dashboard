import { expect, type Page, test } from "@playwright/test";

import { Management, SEED } from "./clavia";
import { watchForErrors } from "./support";

/** Whether the stack runs a decision engine (OpenFGA beside Clavia), as clavia's test/e2e does and CI says. */
const ENGINE = process.env.E2E_FGA === "1";

const MODEL = `model
  schema 1.1

type user

type document
  relations
    define owner: [user]
    define viewer: [user] or owner
`;

// An API's fine-grained authorization, set up from the dashboard: the model written in OpenFGA's language in its editor,
// checked as it is typed and refused where it points, its versions, its relationships, a decision tried without the
// API, then switching it off and deleting the store through their confirmations.
test.describe("an API's authorization", () => {
  test.skip(!SEED, "E2E_CLAVIA_SEED names the stack's machine client, which makes the API.");

  let management: Management;
  let api: { id: string; name: string };

  test.beforeAll(async () => {
    management = await Management.connect();
    api = await management.createApiNamed();
  });

  test.afterAll(async () => {
    await management?.deleteApi(api.id);
    await management?.dispose();
  });

  const views = (page: Page) => page.getByRole("navigation", { name: "Fine-grained authorization" });

  test("the view opens, and a model whose syntax is wrong is refused on the line it points at", async ({ page }) => {
    const errors = watchForErrors(page);

    await page.goto(`apis/${api.id}/authorization`);

    await expect(
      page.getByRole("navigation", { name: "Sections" }).getByRole("link", { name: "Authorization", exact: true }),
    ).toHaveAttribute("aria-current", "page");
    await expect(views(page).getByRole("link", { name: "Model" })).toHaveAttribute("aria-current", "page");
    const model = page.getByRole("textbox", { name: "Model" });
    await expect(model).toContainText("type user");
    // The editor, loaded for this view: its line numbers, and the model coloured by kind of token.
    await expect(page.locator(".cm-lineNumbers")).toBeVisible();
    await expect(page.locator(".cl-code-keyword").first()).toHaveText("model");
    await expect(page.locator(".cl-code-type").first()).toHaveText("user");

    await model.fill("model\n  schema 1.1\ntype user\ntype document\n  relations\n    define viewer: [user");

    // Checked as it is typed: the error names its line, and the line itself is marked.
    await expect(page.getByText(/^Line 6, column \d+:/)).toBeVisible();
    await expect(page.locator(".cl-code-line-error")).toContainText("define viewer");
    await page.getByRole("button", { name: "Save and switch on" }).click();
    await expect(page.locator("[data-sonner-toast]").first()).toHaveText(/^Line 6, column \d+:/);
    expect(errors).toEqual([]);
  });

  test("a view the engine has nothing for says why", async ({ page }) => {
    test.skip(ENGINE, "With an engine, the next test switches authorization on.");
    const errors = watchForErrors(page);

    await page.goto(`apis/${api.id}/authorization/versions`);

    await expect(page.getByText("No store yet")).toBeVisible();
    expect(errors).toEqual([]);
  });

  test("switched on, it keeps versions, answers a decision, switches off and deletes its store", async ({ page }) => {
    test.skip(!ENGINE, "E2E_FGA=1 says the stack runs OpenFGA.");
    const errors = watchForErrors(page);

    await page.goto(`apis/${api.id}/authorization`);
    await page.getByRole("textbox", { name: "Model" }).fill(MODEL);
    await page.getByRole("button", { name: "Save and switch on" }).click();
    // Switching it on the first time creates the API's store in OpenFGA and writes the model: seconds on a stack just
    // started, more than the usual wait. The save's outcome is read first, so a refusal fails with Clavia's words.
    const outcome = page.locator("[data-sonner-toast]").first();
    await expect(outcome).toBeVisible({ timeout: 15_000 });
    await expect(outcome).toHaveText(/^Model saved and put in force\./);
    await expect(page.getByText("On", { exact: true })).toBeVisible();

    await views(page).getByRole("link", { name: "Versions" }).click();
    await expect(page.getByText("In force", { exact: true })).toBeVisible();
    const show = page.getByRole("button", { name: /^Show version / }).first();
    const version = (await show.getAttribute("aria-label"))?.replace(/^Show version /, "") ?? "";
    expect(version).toMatch(/^[0-9A-HJKMNP-TV-Z]{26}$/);
    await show.click();
    await expect(page.getByRole("dialog")).toContainText("define viewer: [user] or owner");
    await page.getByRole("dialog").getByRole("button", { name: "Close" }).click();

    await views(page).getByRole("link", { name: "Relationships" }).click();
    await page.getByRole("textbox", { name: "Object, as type:id" }).fill("document:q3-report");
    await page.getByRole("button", { name: "Read", exact: true }).click();
    await expect(page.getByText("No relationships")).toBeVisible();

    await views(page).getByRole("link", { name: "Try a decision" }).click();
    await page.getByRole("textbox", { name: "Email or ID" }).fill("00000000-0000-4000-8000-000000000000");
    await page.getByRole("textbox", { name: "Object" }).fill("q3-report");
    await page.getByRole("button", { name: "Ask" }).click();
    // A person Clavia does not know is refused before the engine is asked.
    await expect(page.getByText("Denied", { exact: true })).toBeVisible();
    await expect(page.getByText(/Clavia does not know this person/)).toBeVisible();
    await expect(page.getByText("subject_inactive", { exact: true })).toBeVisible();
    await expect(page.getByRole("term").filter({ hasText: "Model version" })).toBeVisible();
    await expect(page.locator(`.cl-id-value[title="${version}"]`)).toHaveText(
      `${version.slice(0, 6)}…${version.slice(-4)}`,
    );

    await views(page).getByRole("link", { name: "Model" }).click();
    await page.getByRole("button", { name: "Switch off…" }).click();
    const switchOff = page.getByRole("dialog");
    await expect(switchOff).toContainText("Every decision the API's applications ask for is refused");
    await switchOff.getByRole("button", { name: "Switch off", exact: true }).click();
    await expect(page.getByText("Off", { exact: true })).toBeVisible();

    await page.getByRole("button", { name: "Delete the store…" }).click();
    const deletion = page.getByRole("dialog");
    const confirm = deletion.getByRole("button", { name: "Delete the store", exact: true });
    await expect(confirm).toBeDisabled();
    await deletion.getByLabel(`Type ${api.name} to confirm`).fill(api.name);
    await confirm.click();
    // The store is gone: a view that reads it says so (the status line says Off, and no more, #243).
    await expect(page.getByText("Off", { exact: true })).toBeVisible();
    await views(page).getByRole("link", { name: "Versions" }).click();
    await expect(page.getByText("No store yet")).toBeVisible();
    expect(errors).toEqual([]);
  });
});
