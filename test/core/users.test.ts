import { describe, expect, it } from "vitest";

import { ACCOUNT_STATUS_LABELS, accountStatus, invitationNotSent, secondFactor } from "@/core/users";

describe("an account's status", () => {
  it("is active once its address is confirmed", () => {
    expect(accountStatus({ is_active: true, email_verified: true })).toBe("active");
  });

  it("flags an address nobody confirmed", () => {
    expect(accountStatus({ is_active: true, email_verified: false })).toBe("unconfirmed");
  });

  it("is deactivated, whatever its address", () => {
    expect(accountStatus({ is_active: false, email_verified: true })).toBe("deactivated");
    expect(accountStatus({ is_active: false, email_verified: false })).toBe("deactivated");
  });

  it("has one word each", () => {
    expect(Object.values(ACCOUNT_STATUS_LABELS)).toEqual(["Active", "Deactivated", "Address unconfirmed"]);
  });
});

describe("an account's second factor", () => {
  it("names the passkeys", () => {
    expect(secondFactor({ mfa_enrolled: true, passkey_count: 1 })).toBe("Passkey");
    expect(secondFactor({ mfa_enrolled: true, passkey_count: 3 })).toBe("3 passkeys");
  });

  it("is an authenticator app when enrolled without a passkey", () => {
    expect(secondFactor({ mfa_enrolled: true, passkey_count: 0 })).toBe("Authenticator app");
  });

  it("is nothing when signing in asks for no second factor", () => {
    expect(secondFactor({ mfa_enrolled: false, passkey_count: 0 })).toBeNull();
  });
});

describe("an invitation not sent", () => {
  it("says the account exists, and why no link is on its way", () => {
    const message = invitationNotSent("service_unavailable");
    expect(message).toMatch(/^The account was made, but no invitation was sent: no mail can be sent/);
    expect(message).toContain("user's page");
  });

  it("names a limit reached, and a scope missing", () => {
    expect(invitationNotSent("rate_limited")).toContain("try again later");
    expect(invitationNotSent("forbidden")).toContain("create:user_tickets");
  });

  it("still says the account exists when the reason is unknown", () => {
    expect(invitationNotSent("unavailable")).toContain("The account was made");
  });
});
