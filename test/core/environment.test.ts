import { describe, expect, it } from "vitest";

import { environmentName } from "@/core/environment";

describe("the deployment's name", () => {
  it("is the setting, when there is one", () => {
    expect(environmentName("Staging", "auth.acme.example")).toBe("Staging");
    expect(environmentName("  Production EU ", "auth.clavia.test")).toBe("Production EU");
  });

  it("is Development on a name reserved for testing", () => {
    for (const host of [
      "auth.clavia.test",
      "localhost",
      "auth.localhost",
      "auth.acme.example",
      "x.invalid",
      "AUTH.CLAVIA.TEST.",
    ]) {
      expect(environmentName(null, host), host).toBe("Development");
    }
  });

  it("is Production anywhere else, the cautious reading", () => {
    expect(environmentName(undefined, "auth.acme.com")).toBe("Production");
    expect(environmentName("", "login.test-company.io")).toBe("Production");
  });
});
