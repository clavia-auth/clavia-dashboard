import { describe, expect, it } from "vitest";

import { TokenSigner } from "@/components/tools/sign-token";
import type { TokenDraft } from "@/core/jwt-builder";

const draft = (alg: string): TokenDraft => ({ header: { alg, typ: "JWT" }, payload: { sub: "user-1", iat: 1 } });

function parts(token: string) {
  const [header = "", payload = "", signature = ""] = token.split(".");

  return {
    data: new TextEncoder().encode(`${header}.${payload}`),
    signature: new Uint8Array(Buffer.from(signature, "base64url")),
  };
}

describe("TokenSigner", () => {
  it("leaves an unsigned token's signature empty", async () => {
    const { token, publicKey } = await new TokenSigner().sign(draft("none"), "");

    expect(token.endsWith(".")).toBe(true);
    expect(publicKey).toBeNull();
  });

  it("signs with HMAC and the secret given", async () => {
    const secret = "a secret long enough for HS256, 32+";
    const { token } = await new TokenSigner().sign(draft("HS256"), secret);
    const key = await crypto.subtle.importKey(
      "raw",
      new TextEncoder().encode(secret),
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["verify"],
    );
    const { data, signature } = parts(token);

    expect(await crypto.subtle.verify("HMAC", key, signature, data)).toBe(true);
  });

  it.each([
    ["ES256", { name: "ECDSA", namedCurve: "P-256" }, { name: "ECDSA", hash: "SHA-256" }],
    ["PS256", { name: "RSA-PSS", hash: "SHA-256" }, { name: "RSA-PSS", saltLength: 32 }],
    ["RS256", { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, { name: "RSASSA-PKCS1-v1_5" }],
  ])("signs %s with a key it makes, whose public half checks the signature", async (alg, importAs, verifyAs) => {
    const signer = new TokenSigner();
    const { token, publicKey } = await signer.sign(draft(alg), "");
    const again = await signer.sign(draft(alg), "");
    if (publicKey === null) throw new Error("no public key");
    const key = await crypto.subtle.importKey("jwk", publicKey, importAs, false, ["verify"]);
    const { data, signature } = parts(token);

    expect(publicKey).toMatchObject({ alg, use: "sig" });
    expect(publicKey).not.toHaveProperty("d");
    expect(again.publicKey).toEqual(publicKey);
    expect(await crypto.subtle.verify(verifyAs, key, signature, data)).toBe(true);
  });
});
