import { describe, expect, it } from "vitest";

import { isMultiFactor, signInMethod } from "@/core/sign-in-method";

describe("how an operator signed in", () => {
  it("names a passkey, whichever kind", () => {
    expect(signInMethod(["hwk", "user", "mfa"])).toBe("a passkey");
    expect(signInMethod(["swk", "mfa"])).toBe("a passkey");
  });

  it("names both factors of a two-step sign-in", () => {
    expect(signInMethod(["pwd", "otp", "mfa"])).toBe("a password and a one-time code");
    expect(signInMethod(["pwd", "hwk", "mfa"])).toBe("a password and a passkey");
    expect(signInMethod(["ext", "otp", "mfa"])).toBe("another provider and a one-time code");
  });

  it("names a single factor", () => {
    expect(signInMethod(["pwd"])).toBe("a password");
    expect(signInMethod(["otp"])).toBe("a one-time code");
  });

  it("says nothing of an amr it cannot read", () => {
    expect(signInMethod([])).toBeNull();
    expect(signInMethod(["mfa"])).toBeNull();
    expect(signInMethod(["kba"])).toBeNull();
  });

  it("knows a sign-in that took two factors", () => {
    expect(isMultiFactor(["pwd", "otp", "mfa"])).toBe(true);
    expect(isMultiFactor(["pwd"])).toBe(false);
  });
});
