import { expect, test } from "@playwright/test";

import { Management, SEED } from "./clavia";
import { watchForErrors } from "./support";

test.skip(!SEED, "E2E_CLAVIA_SEED names the machine client of the stack; clavia's test/e2e/up.sh writes it.");

// The tenant's look is the whole tenant's: the test puts Clavia's back whatever happens.
test.describe("branding", () => {
  test("the tenant takes a colour and a logo, and a stylesheet once Clavia accepts it", async ({ page }) => {
    const errors = watchForErrors(page);
    const management = await Management.connect();
    // From Clavia's look: a test that timed out never ran its cleanup, and its retry would find its look saved.
    await management.resetBranding();
    try {
      await page.goto("branding");
      await expect(page.getByRole("heading", { level: 1, name: "Branding" })).toBeVisible();

      // A colour and a logo, saved together.
      await page.getByLabel("Colour, as # and six hexadecimal digits").fill("#0f766e");
      await page.getByLabel(/^Choose (a|another) logo…$/).setInputFiles({
        name: "acme.png",
        mimeType: "image/png",
        buffer: Buffer.from(LOGO, "base64"),
      });
      await expect(page.getByRole("img", { name: "The logo chosen, not saved yet" })).toBeVisible();
      await page.getByRole("button", { name: "Save look" }).click();
      await expect(page.getByText("Look saved.")).toBeVisible();
      await page.reload();
      await expect(page.getByLabel("Colour, as # and six hexadecimal digits")).toHaveValue("#0f766e");
      await expect(page.getByRole("img", { name: "The logo", exact: true })).toBeVisible();

      // A stylesheet Clavia refuses is not kept, and says why; one it takes is shown as it keeps it.
      await page.getByRole("link", { name: "Stylesheet" }).click();
      // The code editor, once loaded in place of the plain field it starts as: typing before would be lost.
      await expect(page.locator(".cm-lineNumbers")).toBeVisible();
      const editor = page.getByRole("textbox", { name: "Stylesheet" });
      await editor.fill("@import url(https://example.com/x.css);");
      await page.getByRole("button", { name: "Save stylesheet" }).click();
      const refused = page.getByRole("list", { name: "What Clavia refused" });
      await expect(refused).toBeVisible();
      // Clavia names the line at fault: listed with it, and marked on it in the editor.
      await expect(refused.getByText(/^Line 1: /)).toBeVisible();
      await expect(page.locator(".cl-code-line-error")).toHaveCount(1);

      await editor.fill(".clavia-card { border-radius: 4px; }");
      await page.getByRole("button", { name: "Save stylesheet" }).click();
      await expect(page.getByText("Stylesheet saved, as Clavia keeps it.")).toBeVisible();
      await expect(page.getByRole("button", { name: "Remove the stylesheet…" })).toBeVisible();
      expect(errors).toEqual([]);
    } finally {
      await management.resetBranding().catch(() => undefined);
      await management.dispose();
    }
  });
});

/** A 16 by 16 PNG, the smallest logo Clavia takes. */
const LOGO =
  "iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAIAAACQkWg2AAAAFklEQVR4nGOQ9+shCTGMahjVMHw1AAD0VPkBhp9RHwAAAABJRU5ErkJggg==";
