import { describe, expect, it } from "vitest";

import {
  DEFAULT_CONTENT_ENCRYPTION,
  keyType,
  readPastedKeys,
  REQUEST_OBJECT_ALGORITHMS,
  REQUEST_OBJECT_CONTENT_ENCRYPTIONS,
  REQUEST_OBJECT_ENCRYPTION_ALGORITHMS,
} from "@/core/client-keys";

/** RFC 7517 Appendix A.1: a public P-256 key. */
const EC = {
  kty: "EC",
  crv: "P-256",
  kid: "app-1",
  x: "MKBCTNIcKUSDii11ySs3526iDZ8AiTo7Tu6KPAqv7D4",
  y: "4Etl6SRW2YiLUrN5vfvVHuhp7x8PxltmWWlbbM4IFyM",
};

describe("a pasted key set", () => {
  it("is read as a JWK Set, one key, or a list of keys", () => {
    for (const text of [JSON.stringify({ keys: [EC] }), JSON.stringify(EC), JSON.stringify([EC])]) {
      const read = readPastedKeys(text);
      expect(read.ok && read.jwks.keys).toEqual([EC]);
    }
  });

  it("refuses a private key before anything is sent, saying it has leaked", () => {
    const read = readPastedKeys(JSON.stringify({ keys: [{ ...EC, d: "secret" }] }));

    expect(read.ok).toBe(false);
    expect(!read.ok && read.reason).toBe("private");
    expect(!read.ok && read.message).toContain("replace it");
    expect(!read.ok && read.message).not.toContain("secret");
  });

  it.each([
    ["", "empty"],
    ["{not json", "json"],
    ['{"keys": []}', "shape"],
    ['{"keys": "EC"}', "shape"],
    ['"a string"', "shape"],
    [JSON.stringify({ keys: Array.from({ length: 11 }, (_, i) => ({ ...EC, kid: `k${i}` })) }), "too_many"],
  ])("refuses %j as %s", (text, reason) => {
    const read = readPastedKeys(text);

    expect(!read.ok && read.reason).toBe(reason);
  });
});

describe("a key, as the dashboard names it", () => {
  it("is its type and curve, or an RSA key's size", () => {
    expect(keyType({ kty: "EC", crv: "P-256", x: "", y: "" })).toBe("EC P-256");
    expect(keyType({ kty: "OKP", crv: "Ed25519", x: "" })).toBe("OKP Ed25519");
    expect(keyType({ kty: "RSA", n: "A".repeat(342), e: "AQAB" })).toBe("RSA, about 2048 bits");
  });
});

it("offers Clavia's algorithms only: never PS256, never none", () => {
  expect(REQUEST_OBJECT_ALGORITHMS).toEqual(["ES256", "Ed25519", "EdDSA", "RS256"]);
});

describe("what an application encrypts its requests with", () => {
  it("offers what Clavia decrypts only: RSA-OAEP-256, and the four content encryptions", () => {
    expect(REQUEST_OBJECT_ENCRYPTION_ALGORITHMS).toEqual(["RSA-OAEP-256"]);
    expect(REQUEST_OBJECT_CONTENT_ENCRYPTIONS).toEqual(["A256GCM", "A128GCM", "A256CBC-HS512", "A128CBC-HS256"]);
  });

  it("names the registration's default content encryption (OpenID Connect Dynamic Client Registration §2)", () => {
    expect(DEFAULT_CONTENT_ENCRYPTION).toBe("A128CBC-HS256");
  });
});
