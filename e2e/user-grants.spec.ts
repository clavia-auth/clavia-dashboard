import { expect, test } from "@playwright/test";

import { Management, SEED } from "./clavia";
import { watchForErrors } from "./support";

test.skip(!SEED, "E2E_CLAVIA_SEED names the machine client of the stack; clavia's test/e2e/up.sh writes it.");

test("an operator lets only a granted application act for people on an API", async ({ page }) => {
  const errors = watchForErrors(page);
  const management = await Management.connect();
  const reports = await management.createApiNamed(["reports:read", "reports:write"]);
  const granted = await management.createWebClient();
  const other = await management.createWebClient();
  try {
    await page.goto(`applications/${encodeURIComponent(granted.clientId)}/apis`);
    const row = page.getByRole("listitem").filter({ hasText: reports.name });
    await row.getByRole("switch", { name: `Authorize ${reports.name}` }).click();
    await row.getByRole("checkbox", { name: "reports:read" }).check();
    await row.getByRole("button", { name: "Authorize" }).click();
    await expect(page.getByText("Access saved.")).toBeVisible();
    await expect(row.getByText("Not read: every application admitted")).toBeVisible();

    // Every application is still admitted: the grant is kept, not read.
    expect(await management.authorizationRefusal(other.clientId, reports.identifier, "reports:read")).toBeNull();

    await page.goto(`apis/${reports.id}/user-access`);
    // The radio asks first: it stays as it is until the dialog is confirmed, so it is clicked, not checked.
    await page.getByRole("radio", { name: "Only granted applications" }).click();
    const admitGranted = page.getByRole("dialog", { name: /^Admit only granted applications to / });
    await expect(admitGranted).toContainText(other.name);
    await admitGranted.getByRole("button", { name: "Admit only granted" }).click();
    await expect(page.getByText("Only granted applications may act for people on this API now.")).toBeVisible();
    await expect(page.getByRole("radio", { name: "Only granted applications" })).toBeChecked();

    expect(await management.authorizationRefusal(other.clientId, reports.identifier, "reports:read")).toBe(
      "access_denied",
    );
    expect(await management.authorizationRefusal(granted.clientId, reports.identifier, "reports:write")).toBe(
      "invalid_scope",
    );
    expect(await management.authorizationRefusal(granted.clientId, reports.identifier, "reports:read")).toBeNull();

    // Widened from the API's tab, whose editors start again from the grant once it is saved: the save still says so.
    const grantedRow = page.getByRole("listitem").filter({ hasText: granted.name });
    await grantedRow.getByRole("checkbox", { name: "reports:write" }).check();
    await grantedRow.getByRole("button", { name: "Save", exact: true }).click();
    await expect(page.locator("[data-sonner-toast]").first()).toHaveText(/^Access saved\./);
    expect(await management.authorizationRefusal(granted.clientId, reports.identifier, "reports:write")).toBeNull();

    // Switched back, after saying the grants stop limiting anyone, every application is admitted again.
    await page.getByRole("radio", { name: "Every application" }).click();
    const admitEvery = page.getByRole("dialog", { name: /^Admit every application to / });
    await expect(admitEvery).toContainText("no longer read");
    await admitEvery.getByRole("button", { name: "Admit every application" }).click();
    await expect(page.locator("[data-sonner-toast]").first()).toHaveText(
      /^Every application may act for people on this API now\./,
    );
    await expect(page.getByRole("radio", { name: "Every application" })).toBeChecked();
    expect(await management.authorizationRefusal(other.clientId, reports.identifier, "reports:read")).toBeNull();
    expect(errors).toEqual([]);
  } finally {
    await management.deleteClient(granted.clientId);
    await management.deleteClient(other.clientId);
    await management.deleteApi(reports.id);
    await management.dispose();
  }
});
