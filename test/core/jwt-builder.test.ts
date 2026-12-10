import { describe, expect, it } from "vitest";

import { decodeToken } from "@/core/jwt";
import { base64url, draftToken, keyKind, signingInput, type TokenFields } from "@/core/jwt-builder";

const NOW = Date.UTC(2026, 11, 10, 12);
const IAT = NOW / 1000;

const EMPTY: TokenFields = {
  alg: "HS256",
  typ: "JWT",
  kid: "",
  iss: "",
  sub: "",
  aud: "",
  lifetime: "",
  scope: "",
  azp: "",
  nonce: "",
  acr: "",
  amr: "",
  name: "",
  email: "",
  emailVerified: false,
  notBeforeNow: false,
  authTimeNow: false,
  withJti: false,
  extra: "",
};

const draft = (fields: Partial<TokenFields>) => draftToken({ ...EMPTY, ...fields }, NOW, () => "jti-1");

describe("draftToken", () => {
  it("leaves out what was left empty, and always says when it was issued", () => {
    expect(draft({})).toEqual({ ok: true, draft: { header: { alg: "HS256", typ: "JWT" }, payload: { iat: IAT } } });
  });

  it("puts the standard and OpenID Connect claims in their types", () => {
    const result = draft({
      typ: "at+jwt",
      kid: "key-1",
      iss: "https://auth.clavia.test",
      sub: "user-1",
      aud: "https://api.acme.test, https://other.test",
      lifetime: "5",
      scope: "openid  read:users",
      amr: "pwd,otp",
      acr: "mfa",
      email: "ada@example.com",
      emailVerified: true,
      notBeforeNow: true,
      authTimeNow: true,
      withJti: true,
    });

    expect(result).toEqual({
      ok: true,
      draft: {
        header: { alg: "HS256", typ: "at+jwt", kid: "key-1" },
        payload: {
          iss: "https://auth.clavia.test",
          sub: "user-1",
          aud: ["https://api.acme.test", "https://other.test"],
          exp: IAT + 300,
          nbf: IAT,
          iat: IAT,
          jti: "jti-1",
          auth_time: IAT,
          acr: "mfa",
          amr: ["pwd", "otp"],
          scope: "openid read:users",
          email: "ada@example.com",
          email_verified: true,
        },
      },
    });
  });

  it("gives one audience as a string", () => {
    expect(draft({ aud: "https://api.acme.test" })).toMatchObject({
      draft: { payload: { aud: "https://api.acme.test" } },
    });
  });

  it("adds the extra claims last, as written", () => {
    expect(draft({ sub: "user-1", extra: '{"sub": "user-2", "tenant": "", "roles": []}' })).toMatchObject({
      draft: { payload: { sub: "user-2", tenant: "", roles: [] } },
    });
  });

  it.each([
    [{ lifetime: "0" }, "lifetime"],
    [{ lifetime: "1.5" }, "lifetime"],
    [{ lifetime: "soon" }, "lifetime"],
    [{ iss: "urn:bad uri" }, "iss"],
    [{ extra: "[1]" }, "extra"],
    [{ extra: "{tenant: acme}" }, "extra"],
  ] as const)("refuses %j, naming the field", (fields, field) => {
    const result = draft(fields);

    expect(result.ok).toBe(false);
    expect(!result.ok && result.errors[field]).toEqual(expect.any(String));
  });
});

describe("signingInput", () => {
  it("is what decodeToken reads back", () => {
    const result = draft({ sub: "Zoë" });
    if (!result.ok) throw new Error("refused");

    const decoded = decodeToken(`${signingInput(result.draft)}.`, NOW);

    expect(decoded).toMatchObject({ kind: "jws", header: result.draft.header, payload: result.draft.payload });
  });
});

describe("base64url", () => {
  it("has no padding and no + or /", () => {
    expect(base64url(new Uint8Array([0xfb, 0xff]))).toBe("-_8");
  });
});

describe("keyKind", () => {
  it("says what each algorithm signs with", () => {
    expect([keyKind("HS512"), keyKind("ES256"), keyKind("none")]).toEqual(["secret", "key_pair", "none"]);
  });
});
