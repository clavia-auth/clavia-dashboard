import { describe, expect, it } from "vitest";

import {
  ACCOUNT_STATUS_LABELS,
  accountStatus,
  invitationNotSent,
  PASSWORD_HELP,
  passwordProblem,
  takesPassword,
  secondFactor,
} from "@/core/users";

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

describe("a password", () => {
  it("is 8 to 256 characters, as Clavia takes it", () => {
    expect(PASSWORD_HELP).toBe("8 to 256 characters.");
    expect(passwordProblem("a".repeat(7))).toBe("At least 8 characters.");
    expect(passwordProblem("a".repeat(8))).toBeNull();
    expect(passwordProblem("a".repeat(256))).toBeNull();
    expect(passwordProblem("a".repeat(257))).toBe("At most 256 characters.");
  });

  it("counts characters, not UTF-16 units: a passphrase with emoji is not cut short", () => {
    const emoji = "🔑".repeat(256);
    expect(emoji.length).toBe(512);
    expect(passwordProblem(emoji)).toBeNull();
    expect(passwordProblem("🔑".repeat(257))).toBe("At most 256 characters.");
  });
});

describe("whether an account's password is offered", () => {
  it("is, for an account in a pool", () => {
    expect(takesPassword("password", "database")).toBe(true);
    expect(takesPassword("acme-workforce", "database")).toBe(true);
  });

  it("is not, for an account another provider or an emailed code signs in", () => {
    expect(takesPassword("google", "social")).toBe(false);
    expect(takesPassword("acme-okta", "oidc")).toBe(false);
    expect(takesPassword("acme-entra", "saml")).toBe(false);
    expect(takesPassword("email", "passwordless")).toBe(false);
  });

  it("is, when the kind is unknown, and Clavia's refusal answers; but never for the email connection", () => {
    expect(takesPassword("acme-workforce", null)).toBe(true);
    expect(takesPassword("google", null)).toBe(true);
    expect(takesPassword("email", null)).toBe(false);
  });
});
