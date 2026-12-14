import { expect, test as setup } from "@playwright/test";

import { signIn } from "./support";

/** Signs the operator in once; the other tests start from the session it leaves. */
setup("an operator signs in through Clavia", async ({ page }) => {
  await signIn(page);

  // The server says "Welcome"; the browser, which knows the operator's time of day, "Good morning" and so on.
  await expect(page.getByRole("heading", { level: 1 })).toContainText(/^(Welcome|Good (morning|afternoon|evening)), /);
  await page.context().storageState({ path: "e2e/.auth/operator.json" });
});
