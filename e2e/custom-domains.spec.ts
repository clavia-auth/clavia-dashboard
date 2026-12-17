import { expect, test } from "@playwright/test";

import { Management, SEED } from "./clavia";
import { CUSTOMER_ZONE, publish, withdraw } from "./zone";

test.skip(!SEED, "E2E_CLAVIA_SEED names the stack's work directory, where clavia's test/e2e/up.sh keeps its DNS zone.");

// The operator adds a domain of their own; the dashboard names the record that proves it, the test publishes it in the
// stack's DNS, and Verify finds it. Deleting it asks for the domain to be typed.
test.describe("custom domains", () => {
  test("a domain the operator adds names its record, is verified once it is published, then deleted", async ({
    page,
  }) => {
    const domain = `login-${Math.random().toString(36).slice(2, 10)}.${CUSTOMER_ZONE}`;
    const recordName = `_clavia-challenge.${domain}`;
    let domainId: string | undefined;

    try {
      await page.goto("custom-domains");
      await expect(page.getByRole("heading", { level: 1, name: "Custom domains" })).toBeVisible();
      await page.getByRole("button", { name: "Add custom domain" }).click();
      const form = page.getByRole("dialog", { name: "Add a custom domain" });
      await form.getByLabel("Domain").fill(domain);
      await form.getByRole("button", { name: "Add custom domain" }).click();

      // Its page: pending, with the records its zone needs.
      await expect(page.getByRole("heading", { level: 1, name: domain })).toBeVisible();
      domainId = /\/custom-domains\/([^/?]+)/.exec(page.url())?.[1];
      await expect(page.locator(".cl-head-meta").getByText("Pending")).toBeVisible();
      await expect(page.getByText(recordName)).toBeVisible();
      const value = (await page.getByText(/^clavia-domain-verification=/).innerText()).trim();
      expect(value).toMatch(/^clavia-domain-verification=[A-Za-z0-9]{32}$/);

      // Not published yet: Verify changes nothing, and says what to check.
      await page.getByRole("button", { name: "Verify" }).click();
      await expect(page.getByText(/^The TXT record was not found\./)).toBeVisible();
      await expect(page.locator(".cl-head-meta").getByText("Pending")).toBeVisible();

      // Published: Verify finds it, and the domain serves.
      await publish(recordName, value);
      await page.getByRole("button", { name: "Verify" }).click();
      await expect(page.getByText(`${domain} is verified: it serves the tenant.`)).toBeVisible();
      await expect(page.locator(".cl-head-meta").getByText("Verified")).toBeVisible();
      await expect(page.getByRole("button", { name: "Verify" })).toHaveCount(0);

      // Listed, verified.
      await page.goto("custom-domains");
      await expect(page.getByRole("link", { name: new RegExp(`^${domain.replaceAll(".", "\\.")}`) })).toBeVisible();

      // Deleting it asks for the domain to be typed.
      await page.getByRole("link", { name: new RegExp(`^${domain.replaceAll(".", "\\.")}`) }).click();
      await page.getByRole("button", { name: "More" }).click();
      await page.getByRole("menuitem", { name: "Delete custom domain…" }).click();
      const remove = page.getByRole("dialog", { name: `Delete ${domain}?` });
      const confirm = remove.getByRole("button", { name: "Delete custom domain" });
      await expect(confirm).toBeDisabled();
      await remove.getByLabel(/to confirm/).fill(domain);
      await confirm.click();
      await expect(page).toHaveURL(/\/custom-domains$/);
      await expect(page.getByText(domain)).toHaveCount(0);
      domainId = undefined;
    } finally {
      // The stack is shared: the record goes, and so does a domain a failed run left behind.
      await withdraw(recordName).catch(() => undefined);
      if (domainId !== undefined) {
        const management = await Management.connect();
        await management.deleteCustomDomain(domainId).catch(() => undefined);
        await management.dispose();
      }
    }
  });
});
