import { describe, expect, it } from "vitest";

import { decodeToken, validity } from "@/core/jwt";

const encode = (value: unknown) => Buffer.from(JSON.stringify(value)).toString("base64url");

const NOW = Date.UTC(2026, 11, 10, 12);
const seconds = (milliseconds: number) => Math.floor(milliseconds / 1000);

const header = { alg: "RS256", typ: "at+jwt", kid: "key-1" };
const payload = {
  iss: "https://auth.clavia.test",
  sub: "user-1",
  scope: "read:users",
  iat: seconds(NOW) - 60,
  exp: seconds(NOW) + 240,
  tenant: "acme",
};
const token = `${encode(header)}.${encode(payload)}.c2lnbmF0dXJl`;

describe("decodeToken", () => {
  it("decodes a JWS's header and payload, and keeps its parts", () => {
    const decoded = decodeToken(token, NOW);

    expect(decoded.kind).toBe("jws");
    if (decoded.kind !== "jws") return;
    expect(decoded.header).toEqual(header);
    expect(decoded.payload).toEqual(payload);
    expect(decoded.parts.signature).toBe("c2lnbmF0dXJl");
    expect(decoded.validity).toBe("valid");
  });

  it("names the registered claims, reads their times, and leaves the issuer's own undescribed", () => {
    const decoded = decodeToken(token, NOW);
    if (decoded.kind !== "jws") throw new Error(decoded.kind);

    const exp = decoded.claims.find((claim) => claim.name === "exp");
    const tenant = decoded.claims.find((claim) => claim.name === "tenant");
    expect(exp).toMatchObject({ description: "Expires at", time: (seconds(NOW) + 240) * 1000 });
    expect(tenant).toMatchObject({ description: null, time: null });
    expect(decoded.headerClaims.find((claim) => claim.name === "kid")?.description).toMatch(/Key the signer used/);
  });

  it("ignores whitespace and a Bearer prefix around the token", () => {
    expect(decodeToken(`  Bearer ${token}\n`, NOW).kind).toBe("jws");
  });

  it("decodes UTF-8 text in the payload", () => {
    const decoded = decodeToken(`${encode(header)}.${encode({ name: "Zoë Ånström" })}.`, NOW);

    expect(decoded.kind === "jws" && decoded.payload).toEqual({ name: "Zoë Ånström" });
  });

  it("keeps a payload that is not JSON as text", () => {
    const decoded = decodeToken(`${encode(header)}.${Buffer.from("hello").toString("base64url")}.`, NOW);

    expect(decoded).toMatchObject({ kind: "jws", payload: "hello", claims: [], validity: "unbounded" });
  });

  it("shows a JWE's protected header only", () => {
    const decoded = decodeToken(`${encode({ alg: "RSA-OAEP", enc: "A256GCM" })}.a.b.c.d`, NOW);

    expect(decoded).toMatchObject({ kind: "jwe", header: { alg: "RSA-OAEP", enc: "A256GCM" } });
  });

  it.each([
    ["", "Paste a token"],
    ["abc", "this has 1"],
    ["a.b.c.d", "this has 4"],
    ["e30.e30.sig+nature", "Part 3"],
    [`${Buffer.from("[1]").toString("base64url")}.e30.`, "header is not a JSON object"],
    ["not-json.e30.", "header is not a JSON object"],
    [`${encode(header)}.gA.`, "payload is not base64url-encoded text"],
  ])("refuses %j, saying why", (input, reason) => {
    const decoded = decodeToken(input, NOW);

    expect(decoded.kind).toBe("invalid");
    expect(decoded.kind === "invalid" && decoded.reason).toContain(reason);
  });
});

describe("validity", () => {
  it("reads exp and nbf against now", () => {
    expect(validity({ exp: seconds(NOW) }, NOW)).toBe("expired");
    expect(validity({ nbf: seconds(NOW) + 1 }, NOW)).toBe("not_yet_valid");
    expect(validity({ nbf: seconds(NOW), exp: seconds(NOW) + 1 }, NOW)).toBe("valid");
    expect(validity({ exp: "tomorrow" }, NOW)).toBe("unbounded");
    expect(validity({ exp: 1e300 }, NOW)).toBe("unbounded");
  });
});
