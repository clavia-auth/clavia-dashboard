import { base64url, keyKind, type SigningAlgorithm, signingInput, type TokenDraft } from "@/core/jwt-builder";

/**
 * Signing a drafted token in the browser, with Web Crypto: HMAC with the secret the operator typed, or a key pair
 * made here for the occasion and never sent anywhere. Its public half is returned, as a JWK, so the signature can be
 * checked elsewhere. ECDSA signatures come from Web Crypto as `r ‖ s`, which is JWS's form already (RFC 7518 §3.4).
 */

type KeyPairAlgorithm = Exclude<SigningAlgorithm, "none" | `HS${string}`>;

const HASHES = { HS256: "SHA-256", HS384: "SHA-384", HS512: "SHA-512" } as const;

const KEY_PAIRS: Record<
  KeyPairAlgorithm,
  { generate: RsaHashedKeyGenParams | EcKeyGenParams; sign: AlgorithmIdentifier | RsaPssParams | EcdsaParams }
> = {
  RS256: {
    generate: {
      name: "RSASSA-PKCS1-v1_5",
      modulusLength: 2048,
      publicExponent: new Uint8Array([1, 0, 1]),
      hash: "SHA-256",
    },
    sign: { name: "RSASSA-PKCS1-v1_5" },
  },
  PS256: {
    generate: { name: "RSA-PSS", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" },
    // RFC 7518 §3.5: the salt is as long as the hash.
    sign: { name: "RSA-PSS", saltLength: 32 },
  },
  ES256: {
    generate: { name: "ECDSA", namedCurve: "P-256" },
    sign: { name: "ECDSA", hash: "SHA-256" },
  },
};

export type SignedToken = Readonly<{ token: string; publicKey: JsonWebKey | null }>;

/**
 * Key pairs made in this page, one per algorithm, kept while it stays open: tokens built one after the other share
 * a key, so its public half is copied once.
 */
export class TokenSigner {
  readonly #pairs = new Map<KeyPairAlgorithm, Promise<CryptoKeyPair>>();

  async sign(draft: TokenDraft, secret: string): Promise<SignedToken> {
    const algorithm = draft.header.alg as SigningAlgorithm;
    const input = signingInput(draft);
    const data = new TextEncoder().encode(input);

    switch (keyKind(algorithm)) {
      case "none":
        return { token: `${input}.`, publicKey: null };
      case "secret": {
        const key = await crypto.subtle.importKey(
          "raw",
          new TextEncoder().encode(secret),
          { name: "HMAC", hash: HASHES[algorithm as keyof typeof HASHES] },
          false,
          ["sign"],
        );
        const signature = await crypto.subtle.sign("HMAC", key, data);

        return { token: `${input}.${base64url(new Uint8Array(signature))}`, publicKey: null };
      }
      case "key_pair": {
        const pair = await this.#pair(algorithm as KeyPairAlgorithm);
        const signature = await crypto.subtle.sign(
          KEY_PAIRS[algorithm as KeyPairAlgorithm].sign,
          pair.privateKey,
          data,
        );
        const { kty, n, e, crv, x, y } = await crypto.subtle.exportKey("jwk", pair.publicKey);
        const publicKey = Object.fromEntries(
          Object.entries({ kty, n, e, crv, x, y, alg: algorithm, use: "sig" }).filter(
            ([, value]) => value !== undefined,
          ),
        ) as JsonWebKey;

        return { token: `${input}.${base64url(new Uint8Array(signature))}`, publicKey };
      }
    }
  }

  #pair(algorithm: KeyPairAlgorithm): Promise<CryptoKeyPair> {
    let pair = this.#pairs.get(algorithm);
    if (pair === undefined) {
      pair = crypto.subtle.generateKey(KEY_PAIRS[algorithm].generate, true, ["sign", "verify"]);
      this.#pairs.set(algorithm, pair);
    }

    return pair;
  }
}
