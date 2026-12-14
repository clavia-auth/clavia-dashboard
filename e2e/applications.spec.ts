import { expect, test } from "@playwright/test";

import { Management, SEED } from "./clavia";
import { watchForErrors } from "./support";

// Each test makes an application under a name no other test uses, and deletes it after.
test.describe("an application", () => {
  test.skip(!SEED, "E2E_CLAVIA_SEED names the machine client of the stack; clavia's test/e2e/up.sh writes it.");

  test("is created on a page of its own, its secret shown once, then deleted with its client ID typed", async ({
    page,
  }) => {
    const errors = watchForErrors(page);
    const management = await Management.connect();
    const name = `e2e app ${Math.random().toString(36).slice(2, 10)}`;
    let clientId: string | undefined;
    try {
      await page.goto("applications");
      await page.getByRole("link", { name: "Create application" }).click();
      await expect(page.getByRole("heading", { level: 1, name: "Create an application" })).toBeVisible();

      await expect(page.getByRole("radio", { name: /^Regular web application/ })).toBeChecked();
      await page.getByLabel("Name", { exact: true }).fill(name);
      await page.getByLabel("Redirect URIs").fill("https://app.example/callback");
      await page.getByRole("button", { name: "Create application" }).click();

      // The secret, once: Done waits until the operator says it is stored.
      const created = page.getByRole("dialog", { name: `${name} is created` });
      await expect(created.getByText("Store the client secret now")).toBeVisible();
      const open = created.getByRole("button", { name: "Open the application" });
      await expect(open).toBeDisabled();
      await created.getByLabel("I have stored it somewhere safe").check();
      await open.click();

      await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
      clientId = decodeURIComponent(new URL(page.url()).pathname.split("/").pop()!);
      await expect(page.getByText("Application · Regular web application")).toBeVisible();

      await page.getByRole("button", { name: "More" }).click();
      await page.getByRole("menuitem", { name: "Delete application…" }).click();
      const confirm = page.getByRole("dialog", { name: `Delete ${name}?` });
      const remove = confirm.getByRole("button", { name: "Delete application" });
      await expect(remove).toBeDisabled();
      await confirm.getByRole("textbox").fill(clientId);
      await remove.click();

      await expect(page).toHaveURL(/\/dashboard\/applications$/);
      clientId = undefined;
      expect(errors).toEqual([]);
    } finally {
      if (clientId !== undefined) await management.deleteClient(clientId);
      await management.dispose();
    }
  });

  test("asks before requiring DPoP, not before turning it off", async ({ page }) => {
    const management = await Management.connect();
    const name = `e2e dpop ${Math.random().toString(36).slice(2, 10)}`;
    let clientId: string | undefined;
    try {
      await page.goto("applications/new");
      await page.getByRole("radio", { name: /^Single-page or native app/ }).check();
      await page.getByLabel("Name", { exact: true }).fill(name);
      await page.getByLabel("Redirect URIs").fill("https://app.example/callback");
      await page.getByRole("button", { name: "Create application" }).click();
      // A public application has no secret: it opens at once.
      await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
      clientId = decodeURIComponent(new URL(page.url()).pathname.split("/").pop()!);

      // A change that breaks nothing live saves at once.
      await page.getByLabel("Name", { exact: true }).fill(`${name} 2`);
      await expect(page.getByText("1 unsaved change: Name changed")).toBeVisible();
      await page.getByRole("button", { name: "Discard" }).click();
      await expect(page.getByText("1 unsaved change")).toHaveCount(0);

      await page.getByRole("switch", { name: "Require DPoP" }).check();
      await expect(page.getByText("1 unsaved change: Require DPoP turned on")).toBeVisible();
      await page.getByRole("button", { name: "Save change…" }).click();

      const ask = page.getByRole("dialog", { name: `Save this change to ${name}?` });
      await expect(ask.getByText("without a DPoP proof", { exact: false }).first()).toBeVisible();
      await ask.getByRole("button", { name: "Save change", exact: true }).click();

      await expect(page.getByText("Settings saved.")).toBeVisible();
      await page.reload();
      await expect(page.getByRole("switch", { name: "Require DPoP" })).toBeChecked();
      await expect(page.getByText("DPoP required")).toBeVisible();

      // Loosening breaks nothing live: it saves at once.
      await page.getByRole("switch", { name: "Require DPoP" }).uncheck();
      await expect(page.getByText("1 unsaved change: Require DPoP turned off")).toBeVisible();
      await page.getByRole("button", { name: "Save change", exact: true }).click();
      await expect(page.getByRole("dialog")).toHaveCount(0);
      await expect(page.getByText("Settings saved.")).toBeVisible();
      await page.reload();
      await expect(page.getByRole("switch", { name: "Require DPoP" })).not.toBeChecked();
    } finally {
      if (clientId !== undefined) await management.deleteClient(clientId);
      await management.dispose();
    }
  });

  test("names its sign-in methods' tab as everywhere else, and takes a logo through the design system's picker", async ({
    page,
  }) => {
    const errors = watchForErrors(page);
    const management = await Management.connect();
    const name = `e2e logo ${Math.random().toString(36).slice(2, 10)}`;
    let clientId: string | undefined;
    try {
      await page.goto("applications/new");
      await page.getByRole("radio", { name: /^Single-page or native app/ }).check();
      await page.getByLabel("Name", { exact: true }).fill(name);
      await page.getByLabel("Redirect URIs").fill("https://app.example/callback");
      await page.getByRole("button", { name: "Create application" }).click();
      await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
      clientId = decodeURIComponent(new URL(page.url()).pathname.split("/").pop()!);

      // The application's tabs, in the page: the console's own navigation names the section Sign-in methods too.
      const tabs = page.getByRole("main").getByRole("navigation", { name: "Sections" });
      await tabs.getByRole("link", { name: "Sign-in methods", exact: true }).click();
      await expect(page).toHaveURL(/\/connections$/);

      await tabs.getByRole("link", { name: "Branding" }).click();
      const picker = page.getByLabel("Choose a logo…");
      await expect(page.getByText("No file chosen")).toBeVisible();
      await picker.setInputFiles({ name: "acme.png", mimeType: "image/png", buffer: Buffer.from(LOGO, "base64") });
      await expect(page.getByText("acme.png")).toBeVisible();
      // The preview shows the file chosen, before it is saved: a data: URL, which the console's img-src allows.
      const preview = page.getByRole("img", { name: "The logo chosen, not saved yet" });
      await expect(preview).toHaveAttribute("src", /^data:image\/png;base64,/);
      await expect.poll(() => preview.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBe(16);
      await page.getByRole("button", { name: "Save look" }).click();

      await expect(page.getByText("Logo saved.")).toBeVisible();
      await expect(page.getByLabel("Choose another logo…")).toBeAttached();
      await expect(page.getByText("No file chosen")).toBeVisible();
      expect(errors).toEqual([]);
    } finally {
      if (clientId !== undefined) await management.deleteClient(clientId);
      await management.dispose();
    }
  });
});

/** A 16 by 16 PNG, the smallest logo Clavia takes. */
const LOGO =
  "iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAIAAACQkWg2AAAAFklEQVR4nGOQ9+shCTGMahjVMHw1AAD0VPkBhp9RHwAAAABJRU5ErkJggg==";
