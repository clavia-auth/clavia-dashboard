import { describe, expect, it } from "vitest";

import { mfaPolicyOptions } from "@/components/app/mfa-policy";
import { MFA_POLICIES } from "@/core/mfa-policy";

describe("mfaPolicyOptions", () => {
  it.each(["application", "api", "system"] as const)("offers every policy, weakest first, for %s", (target) => {
    expect(mfaPolicyOptions(target).map((option) => option.value)).toEqual([...MFA_POLICIES]);
  });

  it("words phishing_resistant for an operator: a passkey is required", () => {
    const passkey = mfaPolicyOptions("application").find((option) => option.value === "phishing_resistant");

    expect(passkey?.label).toBe("A passkey is required");
    expect(passkey?.description).toContain("Refused while passkeys are turned off");
  });

  it("names who must meet it, and when it applies", () => {
    expect(mfaPolicyOptions("system")[1]?.description).toMatch(/^Every administrator .* next sign-in\.$/);
    expect(mfaPolicyOptions("api")[2]?.description).toMatch(/^Whoever a token for this API .* next authorization\.$/);
    expect(mfaPolicyOptions("application")[2]?.description).toMatch(/^Whoever signs in through this application/);
  });
});
