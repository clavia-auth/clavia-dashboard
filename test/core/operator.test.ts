import { describe, expect, it } from "vitest";

import type { CurrentSession } from "@clavia-auth/core";

import { Operator } from "@/core/operator";

function session(identity: Partial<CurrentSession["person"]>, scopes: string[] = []): CurrentSession {
  return {
    person: { sub: "user-1", name: null, email: null, email_verified: null, picture: null, ...identity },
    scopes,
    data: null,
  };
}

describe("Operator", () => {
  it("can do exactly what the token's scopes say", () => {
    const operator = Operator.of(session({}, ["read:users", "update:users"]));

    expect(operator.can("read:users")).toBe(true);
    expect(operator.can("update:users")).toBe(true);
    expect(operator.can("delete:users")).toBe(false);
    expect(operator.can("read:audit_events")).toBe(false);
  });

  it("lists its scopes in order, each once", () => {
    expect(Operator.of(session({}, ["update:users", "openid", "read:users", "openid"])).scopes).toEqual([
      "openid",
      "read:users",
      "update:users",
    ]);
  });

  it("is shown by name, else by address, else by subject", () => {
    expect(Operator.of(session({ name: "Ada Lovelace", email: "ada@example.com" })).displayName).toBe("Ada Lovelace");
    expect(Operator.of(session({ email: "ada@example.com" })).displayName).toBe("ada@example.com");
    expect(Operator.of(session({})).displayName).toBe("user-1");
  });

  it.each([
    ["Ada Lovelace", null, "AL"],
    [null, "ada.lovelace@example.com", "AL"],
    [null, "ada@example.com", "AE"],
    ["Ada", null, "A"],
  ])("has initials for an avatar: %s / %s", (name, email, initials) => {
    expect(Operator.of(session({ name, email })).initials).toBe(initials);
  });
});
