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
    await page.getByRole("switch", { name: "Only granted applications" }).click();
    await expect(page.getByRole("alertdialog")).toContainText(other.name);
    await page.getByRole("button", { name: "Admit only granted" }).click();
    await expect(page.getByText("Only granted applications may act for people on this API now.")).toBeVisible();
    await expect(page.getByRole("switch", { name: "Only granted applications" })).toBeChecked();

    expect(await management.authorizationRefusal(other.clientId, reports.identifier, "reports:read")).toBe(
      "access_denied",
    );
    expect(await management.authorizationRefusal(granted.clientId, reports.identifier, "reports:write")).toBe(
      "invalid_scope",
    );
    expect(await management.authorizationRefusal(granted.clientId, reports.identifier, "reports:read")).toBeNull();
    expect(errors).toEqual([]);
  } finally {
    await management.deleteClient(granted.clientId);
    await management.deleteClient(other.clientId);
    await management.deleteApi(reports.id);
    await management.dispose();
  }
});
