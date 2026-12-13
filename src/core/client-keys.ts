/**
 * The public keys an application signs its authorization requests with (Clavia's
 * `docs/design/signed-authorization-requests.md`): what the dashboard reads of a pasted key set, and how it
 * names each key. Clavia decides what it takes and says why; these rules only spare a round trip, and keep a
 * private key from ever leaving the operator's browser for the dashboard's server, let alone Clavia.
 */
import type {
  ClientJwk,
  ClientJwks,
  RequestObjectEncryptionAlg,
  RequestObjectEncryptionEnc,
  RequestObjectSigningAlg,
} from "./management/schemas";

/** The algorithms Clavia accepts for request objects, in the order it lists them. Never PS256, never `none`. */
export const REQUEST_OBJECT_ALGORITHMS = [
  "ES256",
  "Ed25519",
  "EdDSA",
  "RS256",
] as const satisfies readonly RequestObjectSigningAlg[];

/** How Clavia takes an encrypted request's content key (RFC 9101 §6.1): RSA-OAEP-256 alone. */
export const REQUEST_OBJECT_ENCRYPTION_ALGORITHMS = [
  "RSA-OAEP-256",
] as const satisfies readonly RequestObjectEncryptionAlg[];

/** How Clavia takes an encrypted request's content, in the order it lists them: the AEAD modes first. */
export const REQUEST_OBJECT_CONTENT_ENCRYPTIONS = [
  "A256GCM",
  "A128GCM",
  "A256CBC-HS512",
  "A128CBC-HS256",
] as const satisfies readonly RequestObjectEncryptionEnc[];

/**
 * What an application that declared an algorithm and no content encryption is held to (OpenID Connect Dynamic Client
 * Registration §2: "the default for this value is A128CBC-HS256"). Clavia applies it; it is never stored.
 */
export const DEFAULT_CONTENT_ENCRYPTION = "A128CBC-HS256" satisfies RequestObjectEncryptionEnc;

/** RFC 7518 §6.2.2, §6.3.2 and §6.4, RFC 8037 §2: the members only a private key has. */
const PRIVATE_MEMBERS = ["d", "p", "q", "dp", "dq", "qi", "oth", "k"] as const;

/** At most ten keys (Clavia refuses more). */
export const MAX_KEYS = 10;

export type PastedKeys =
  | { readonly ok: true; readonly jwks: ClientJwks }
  | {
      readonly ok: false;
      readonly reason: "empty" | "json" | "shape" | "private" | "too_many";
      readonly message: string;
    };

/**
 * What an operator pasted, as a key set: a JWK Set (`{"keys": [...]}`), a single JWK, or a list of them. A key
 * carrying a private member is refused here, before anything is sent: its private half has leaked, and the
 * key should be replaced, not registered.
 */
export function readPastedKeys(text: string): PastedKeys {
  const trimmed = text.trim();
  if (trimmed === "") {
    return { ok: false, reason: "empty", message: "Paste a JWK Set, or one key." };
  }
  let value: unknown;
  try {
    value = JSON.parse(trimmed);
  } catch {
    return { ok: false, reason: "json", message: "That is not JSON. Paste a JWK Set, or one key." };
  }
  const keys = Array.isArray(value)
    ? value
    : isObject(value) && Array.isArray(value.keys)
      ? value.keys
      : isObject(value) && typeof value.kty === "string"
        ? [value]
        : null;
  if (keys === null || keys.length === 0 || !keys.every(isObject)) {
    return { ok: false, reason: "shape", message: 'A key set is {"keys": [...]}, each key an object with a "kty".' };
  }
  if (keys.length > MAX_KEYS) {
    return { ok: false, reason: "too_many", message: `An application registers at most ${MAX_KEYS} keys.` };
  }
  const leaked = keys.flatMap((key) => PRIVATE_MEMBERS.filter((member) => member in key));
  if (leaked.length > 0) {
    return {
      ok: false,
      reason: "private",
      message: `This is a private key (it has "${leaked[0]}"). It has left its owner: replace it, and paste only its public half.`,
    };
  }

  return { ok: true, jwks: { keys: keys as ClientJwk[] } };
}

/** How the dashboard names a key: its type and curve, as Clavia keeps them. */
export function keyType(key: ClientJwk): string {
  if (key.kty === "RSA") {
    const bits = key.n === undefined ? null : Math.floor((base64UrlLength(key.n) * 6) / 8) * 8;
    return bits === null ? "RSA" : `RSA, about ${roundToPowerOfTwoish(bits)} bits`;
  }

  return key.crv === undefined ? key.kty : `${key.kty} ${key.crv}`;
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function base64UrlLength(value: string): number {
  return value.replace(/=+$/, "").length;
}

/** A modulus's size as people say it: 2048, 3072, 4096 rather than 2040 for a leading byte's bits. */
function roundToPowerOfTwoish(bits: number): number {
  return Math.round(bits / 1024) * 1024;
}
