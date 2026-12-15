import { expect, test } from "@playwright/test";

import { Management, SEED } from "./clavia";
import { DELIVERY_URL, RECEIVER, waitForDelivery, type WebhookEvent } from "./receiver";
import { verifies } from "./standard-webhooks";

// Clavia sends the audit events an operator subscribes a webhook to, signed as Standard Webhooks, to the
// address registered. The secret is shown once, when the webhook is added; a test event goes to that endpoint
// alone, and the delivery log says what was sent and how it went.
test.describe("webhooks", () => {
  test.skip(!RECEIVER || !SEED, "E2E_RECEIVER_URL and E2E_CLAVIA_SEED name the stack's receiver and machine client.");

  test("a webhook the operator adds receives signed events, and its log says so", async ({ page }) => {
    test.setTimeout(120_000);
    const run = Math.random().toString(36).slice(2, 10);
    const path = `/hook/${run}`;
    const description = `e2e receiver ${run}`;
    const management = await Management.connect();
    let userId: string | undefined;
    let webhookId: string | undefined;

    try {
      // The operator adds a webhook for the stack's receiver, to hear when a user is created.
      await page.goto("webhooks");
      await page.getByRole("button", { name: "Add webhook" }).click();
      const form = page.getByRole("dialog", { name: "Add a webhook" });
      await form.getByLabel("URL").fill(`${DELIVERY_URL}${path}`);
      await form.getByLabel("Description").fill(description);
      await form.getByRole("checkbox", { name: /user\.created/ }).check();
      await form.getByRole("button", { name: "Add webhook" }).click();

      // The signing secret, once.
      const shown = page.getByRole("dialog", { name: `${description} added` });
      await expect(shown).toBeVisible();
      await shown.getByRole("button", { name: "Show" }).click();
      const secret = (await shown.locator(".cl-secret-value").innerText()).trim();
      expect(secret).toMatch(/^whsec_[A-Za-z0-9+/]{43}=$/);
      await shown.getByLabel("I have stored it somewhere safe").check();
      await shown.getByRole("button", { name: "Done" }).click();
      await expect(shown).toBeHidden();

      // A test goes to this endpoint alone.
      await page.getByRole("link", { name: description }).click();
      await expect(page.getByRole("heading", { level: 1, name: description })).toBeVisible();
      webhookId = /\/webhooks\/([^/?]+)/.exec(page.url())?.[1];
      await page.getByRole("button", { name: "More" }).click();
      await page.getByRole("menuitem", { name: "Send a test event" }).click();
      await expect(page.getByText(/^Test event queued\./)).toBeVisible();
      // Other scenarios create people meanwhile, and their user.created reaches this endpoint too: each delivery
      // is found by what it is.
      const tested = await waitForDelivery(path, (event) => event.type === "webhook.tested");
      expect(tested.method).toBe("POST");
      expect(verifies(secret, tested.headers, tested.body)).toBe(true);

      // An event it subscribed to goes to it, signed with the same secret, under the id of the audit event.
      userId = (await management.createUsers(1))[0];
      const created = await waitForDelivery(
        path,
        (event) => event.type === "user.created" && event.data.target?.id === userId,
      );
      expect(verifies(secret, created.headers, created.body)).toBe(true);
      const event = JSON.parse(created.body) as WebhookEvent;
      expect(created.headers["webhook-id"]).toBe(event.data.id);

      // The delivery log says both went through.
      await page.getByRole("link", { name: "Deliveries" }).click();
      await expect(page).toHaveURL(/\/deliveries$/);
      const log = page.getByRole("table");
      await expect(log.getByRole("row", { name: /webhook\.tested.*Delivered/ })).toBeVisible();
      // Other scenarios' users may be listed too: one delivered is enough here, its own was checked above.
      await expect(log.getByRole("row", { name: /user\.created.*Delivered/ }).first()).toBeVisible();

      // Rotating the secret asks first, says both sign for a day, and shows the new one once.
      await page.getByRole("button", { name: "More" }).click();
      await page.getByRole("menuitem", { name: "Rotate the signing secret…" }).click();
      const rotate = page.getByRole("dialog", { name: `Rotate the signing secret of ${description}?` });
      await expect(rotate).toContainText("For 24 hours every event is signed with the old and the new secret.");
      await rotate.getByRole("button", { name: "Rotate the secret" }).click();
      const rotated = page.getByRole("dialog", { name: `New signing secret for ${description}` });
      await rotated.getByRole("button", { name: "Show" }).click();
      expect((await rotated.locator(".cl-secret-value").innerText()).trim()).not.toBe(secret);
      await rotated.getByLabel("I have stored it somewhere safe").check();
      await rotated.getByRole("button", { name: "Done" }).click();
      await page.getByRole("link", { name: "Settings" }).click();
      await expect(page.getByText("Two secrets sign every delivery")).toBeVisible();

      // Switching off asks first; a webhook switched off cannot be tested, which its menu says.
      await page.getByRole("button", { name: "More" }).click();
      await page.getByRole("menuitem", { name: "Switch off…" }).click();
      await page
        .getByRole("dialog", { name: `Switch off ${description}?` })
        .getByRole("button", { name: "Switch off" })
        .click();
      // "Off for …" where Clavia says since when (0.15, `disabled_at`), "Off" where it does not (#253).
      await expect(page.locator(".cl-head-meta").getByText(/^Off( for .+)?$/)).toBeVisible();
      await page.getByRole("button", { name: "More" }).click();
      await expect(page.getByRole("menuitem", { name: /Send a test event/ })).toBeDisabled();
      await page.keyboard.press("Escape");

      // Its Activity lists what was done to it.
      await page.getByRole("link", { name: "Activity" }).click();
      await expect(page.getByRole("cell", { name: /^Added the webhook/ })).toBeVisible();
      await expect(page.getByRole("cell", { name: /^Rotated the signing secret/ })).toBeVisible();

      // Deleting cannot be undone: the name is typed.
      await page.getByRole("button", { name: "More" }).click();
      await page.getByRole("menuitem", { name: "Delete webhook…" }).click();
      const remove = page.getByRole("dialog", { name: `Delete ${description}?` });
      const confirm = remove.getByRole("button", { name: "Delete webhook" });
      await expect(confirm).toBeDisabled();
      await remove.getByLabel(/to confirm/).fill(description);
      await confirm.click();
      await expect(page).toHaveURL(/\/webhooks$/);
      await expect(page.getByRole("link", { name: description })).toHaveCount(0);
      webhookId = undefined;
    } finally {
      // The stack is shared, and an operator may have twenty webhooks: this one goes, and the person made.
      if (webhookId !== undefined) await management.deleteWebhook(webhookId).catch(() => undefined);
      if (userId !== undefined) await management.deleteUser(userId).catch(() => undefined);
      await management.dispose();
    }
  });
});
