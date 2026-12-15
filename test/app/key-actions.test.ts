import type { CurrentSession } from "@clavia-auth/core";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ManagementError } from "@/core/management/errors";
import type { EncryptionKeysApi, SamlKeysApi, SigningKeysApi } from "@/core/management/management-api";
import type { EncryptionKey, SigningKey } from "@/core/management/schemas";
import { Operator } from "@/core/operator";

// The actions run as they do in Next, with the operator and the Management API replaced by doubles, and Next's
// navigation recorded instead of thrown.
const navigation = vi.hoisted(() => ({ redirected: [] as string[], refreshed: 0 }));
const context = vi.hoisted(() => ({
  signingKeys: {} as Partial<SigningKeysApi>,
  encryptionKeys: {} as Partial<EncryptionKeysApi>,
  samlKeys: {} as Partial<SamlKeysApi>,
}));

vi.mock("next/navigation", () => ({
  redirect: (path: string) => {
    navigation.redirected.push(path);
  },
  unstable_rethrow: () => {},
}));
vi.mock("next/cache", () => ({
  refresh: () => {
    navigation.refreshed++;
  },
}));
vi.mock("@/server/operator", () => ({
  signedIn: async () => ({
    operator: Operator.of({
      person: { sub: "operator-1", name: null, email: null, email_verified: null, picture: null },
      scopes: ["read:signing_keys", "create:signing_keys", "delete:signing_keys"],
      data: null,
    } satisfies CurrentSession),
    api: context,
    signedInAt: 0,
    amr: [],
  }),
  stepUp: async () => {},
}));

const {
  prepareNextEncryptionKey,
  prepareNextSigningKey,
  revocationCount,
  revokeSigningKey,
  rotateAndRevokeSigningKey,
  rotateEncryptionKey,
  rotateSamlKeys,
  rotateSigningKey,
} = await import("@/app/(console)/keys/actions");

const key = (kid: string) => ({ kid }) as SigningKey;
const encryptionKey = (kid: string) => ({ kid }) as EncryptionKey;
const KID = "kZ3vQ8n1Lm2Xp0Wt7Rx4Hq8d2LmCe1Rq77Kd9QfA";

beforeEach(() => {
  navigation.redirected = [];
  navigation.refreshed = 0;
  context.signingKeys = {};
  context.encryptionKeys = {};
  context.samlKeys = {};
});

describe("rotating the signing key", () => {
  it("promotes the next key and names the keys by their ends", async () => {
    const rotate = vi.fn(async () => ({
      active: key(KID),
      next: key("NEXTnext-0000-9999"),
      retired: null,
      revoked: [],
    }));
    context.signingKeys = { rotate } as Partial<SigningKeysApi>;

    const state = await rotateSigningKey();

    expect(rotate).toHaveBeenCalledWith();
    expect(state).toMatchObject({
      status: "success",
      message: "Key rotated. kZ3v…9QfA signs from now on; NEXT…9999 is the next key.",
    });
    expect(navigation.refreshed).toBe(1);
  });

  it("names the scope Clavia says is missing", async () => {
    context.signingKeys = {
      rotate: async () => {
        throw new ManagementError("forbidden", "Forbidden.", [], "create:signing_keys");
      },
    };

    expect(await rotateSigningKey()).toMatchObject({
      status: "error",
      message: "Your roles do not grant create:signing_keys, which this needs.",
    });
  });
});

describe("rotating and revoking", () => {
  it("asks Clavia to revoke, and stays when the operator's own token still works", async () => {
    const rotate = vi.fn(async () => ({
      active: key("FRESfresh-key-AAAA"),
      next: key("N"),
      retired: null,
      revoked: [key(KID), key("NEXTnext-0000-9999")],
    }));
    context.signingKeys = { rotate, list: async () => [] } as Partial<SigningKeysApi>;

    const state = await rotateAndRevokeSigningKey();

    expect(rotate).toHaveBeenCalledWith({ revoke: true });
    expect(state).toMatchObject({
      status: "success",
      message: "Keys kZ3v…9QfA and NEXT…9999 revoked. FRES…AAAA signs from now on.",
    });
    expect(navigation.redirected).toEqual([]);
  });

  it("sends the operator to sign in again when their own token was among those revoked", async () => {
    context.signingKeys = {
      rotate: async () => ({ active: key("F"), next: key("N"), retired: null, revoked: [key(KID)] }),
      list: async () => {
        throw new ManagementError("unauthenticated", "Unauthorized.");
      },
    } as Partial<SigningKeysApi>;

    await rotateAndRevokeSigningKey();

    expect(navigation.redirected).toEqual(["/signed-out?reason=signing_key_revoked"]);
  });
});

describe("counting what a revocation revokes", () => {
  it("asks Clavia for the key's live tokens, revoking nothing", async () => {
    const previewRevocation = vi.fn(async (kid: string) => ({
      kid,
      status: "retired" as const,
      signed_from: "2026-01-15T10:00:00Z",
      signed_until: "2026-03-01T00:00:00Z",
      access_tokens: { exact: 12, estimated: 1890 },
    }));
    const revoke = vi.fn();
    context.signingKeys = { previewRevocation, revoke };

    expect(await revocationCount(KID)).toEqual({ status: "counted", tokens: { exact: 12, estimated: 1890 } });
    expect(previewRevocation).toHaveBeenCalledWith(KID);
    expect(revoke).not.toHaveBeenCalled();
    expect(navigation.refreshed).toBe(0);
  });

  it("says it could not count when Clavia does not answer, or the key ID is empty", async () => {
    context.signingKeys = {
      previewRevocation: async () => {
        throw new ManagementError("not_found", "No such key.");
      },
    };

    expect(await revocationCount(KID)).toEqual({ status: "failed" });
    expect(await revocationCount("")).toEqual({ status: "failed" });
  });
});

describe("revoking a retired key", () => {
  it("revokes the key named", async () => {
    const revoke = vi.fn(async (kid: string) => key(kid));
    context.signingKeys = { revoke, list: async () => [] };

    const state = await revokeSigningKey(KID);

    expect(revoke).toHaveBeenCalledWith(KID);
    expect(state).toMatchObject({ status: "success", message: "Key kZ3v…9QfA revoked. It has left the key set." });
  });

  it("refuses an empty key ID before Clavia sees it", async () => {
    const revoke = vi.fn(async (kid: string) => key(kid));
    context.signingKeys = { revoke };

    expect((await revokeSigningKey("")).status).toBe("error");
    expect(revoke).not.toHaveBeenCalled();
  });

  it("says what Clavia answers for the active key", async () => {
    context.signingKeys = {
      revoke: async () => {
        throw new ManagementError("conflict", "The active key is replaced by rotate and revoke.");
      },
    };

    expect(await revokeSigningKey(KID)).toMatchObject({ status: "error" });
    expect(navigation.refreshed).toBe(0);
  });
});

describe("preparing next keys", () => {
  it("publishes a next signing key", async () => {
    context.signingKeys = { prepareNext: async () => key(KID) };

    expect(await prepareNextSigningKey()).toMatchObject({
      status: "success",
      message: "Next key kZ3v…9QfA published. The next rotation promotes it.",
    });
  });

  it("publishes a next encryption key", async () => {
    context.encryptionKeys = { prepareNext: async () => encryptionKey(KID) };

    expect(await prepareNextEncryptionKey()).toMatchObject({
      status: "success",
      message: "Next encryption key kZ3v…9QfA published. The next rotation promotes it.",
    });
  });
});

describe("rotating the encryption and SAML keys", () => {
  it("rotates the encryption key on its own", async () => {
    context.encryptionKeys = {
      rotate: async () => ({ active: encryptionKey(KID), next: encryptionKey("NEXTnext-0000-9999"), retired: null }),
    } as Partial<EncryptionKeysApi>;

    expect(await rotateEncryptionKey()).toMatchObject({
      status: "success",
      message: "Encryption key rotated. Clients encrypt to kZ3v…9QfA from now on; NEXT…9999 is the next key.",
    });
  });

  it("says which step of the SAML rollover was taken", async () => {
    context.samlKeys = {
      rotate: async () => ({ step: "introduced", promotes_at: "2026-12-28T00:00:00Z", keys: [] }),
    } as Partial<SamlKeysApi>;

    expect(await rotateSamlKeys()).toMatchObject({
      status: "success",
      message:
        "A next SAML key pair is published beside the current one. Promote it once identity providers have read it.",
    });
  });
});
