import { describe, expect, it } from "vitest";

import {
  SIGNED_OUT,
  SIGNED_OUT_MESSAGES,
  SIGNING_KEY_REVOKED,
  signedOutMessage,
} from "@/components/app/signed-out-messages";

describe("signedOutMessage", () => {
  it("tells an operator who revoked their own token's key to sign in again, and to wait a minute if it fails", () => {
    const message = signedOutMessage(SIGNING_KEY_REVOKED);

    expect(message.title).toBe("Sign in again");
    expect(message.description).toContain("signed your own dashboard token");
    expect(message.description).toContain("wait a minute");
  });

  it("says why a refused sign-in may follow a rotate and revoke", () => {
    expect(signedOutMessage("provider_error").description).toContain("wait a minute");
  });

  it("falls back to plain signed out for no reason, an unknown one, or an object's own name", () => {
    expect(signedOutMessage(undefined)).toBe(SIGNED_OUT);
    expect(signedOutMessage("made_up")).toBe(SIGNED_OUT);
    expect(signedOutMessage("toString")).toBe(SIGNED_OUT);
  });

  it("names every reason it knows", () => {
    expect(Object.keys(SIGNED_OUT_MESSAGES).sort()).toEqual(
      ["access_denied", "provider_error", "signing_key_revoked", "unknown_attempt", "unreachable"].sort(),
    );
  });
});
