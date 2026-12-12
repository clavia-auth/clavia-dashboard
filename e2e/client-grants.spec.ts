import { expect, test } from "@playwright/test";

import { Management, SEED } from "./clavia";
import { watchForErrors } from "./support";

test.skip(!SEED, "E2E_CLAVIA_SEED names the machine client of the stack; clavia's test/e2e/up.sh writes it.");

test("an operator authorizes a machine application on an API, and takes it away", async ({ page }) => {
  const errors = watchForErrors(page);
  const management = await Management.connect();
  const reports = await management.createApiNamed(["reports:read", "reports:write"]);
  const job = await management.createMachineClient();
  try {
    // From the application: its APIs, the server's own granted at the shell.
    await page.goto(`applications/${encodeURIComponent(job.clientId)}/apis`);
    await expect(page.getByRole("heading", { name: "APIs" })).toBeVisible();
    await expect(page.getByText(/clavia clients:grant .* --audience /).first()).toBeVisible();

    const row = page.getByRole("listitem").filter({ hasText: reports.name });
    await row.getByRole("switch", { name: `Authorize ${reports.name}` }).click();
    await row.getByRole("checkbox", { name: "reports:read" }).check();
    await row.getByRole("button", { name: "Authorize" }).click();
    await expect(page.getByText("Access saved.")).toBeVisible();
    await expect(row.getByText("Authorized", { exact: true })).toBeVisible();

    expect(await management.machineToken(job, reports.identifier)).toMatchObject({ scope: "reports:read" });

    // From the API: the same grant, taken away.
    await page.goto(`apis/${reports.id}/applications`);
    const application = page.getByRole("listitem").filter({ hasText: job.clientId });
    await expect(application.getByRole("checkbox", { name: "reports:read" })).toBeChecked();
    await expect(application.getByRole("checkbox", { name: "reports:write" })).not.toBeChecked();
    await application.getByRole("switch", { name: `Authorize ${job.name}` }).click();
    await page.getByRole("button", { name: "Remove access" }).click();
    await expect(page.getByText("Access removed.")).toBeVisible();
    await expect(application.getByRole("switch", { name: `Authorize ${job.name}` })).not.toBeChecked();

    expect(await management.machineToken(job, reports.identifier)).toMatchObject({ error: "access_denied" });
    expect(errors).toEqual([]);
  } finally {
    await management.deleteClient(job.clientId);
    await management.deleteApi(reports.id);
    await management.dispose();
  }
});
