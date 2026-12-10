/**
 * Building a JSON Web Token from a form: the header and the claims an operator fills in, checked and put in the
 * order and the types RFC 7519 and OpenID Connect Core §2 give them, and the signing input (RFC 7515 §5.1) they
 * make. Signing is not here: it needs a key, which the browser holds (`components/tools/sign-token.ts`).
 */

import type { JsonObject } from "./jwt";

/** The algorithms the builder signs with (RFC 7518 §3.1): none, a shared secret, or a key made for the occasion. */
export const SIGNING_ALGORITHMS = ["HS256", "HS384", "HS512", "RS256", "PS256", "ES256", "none"] as const;

export type SigningAlgorithm = (typeof SIGNING_ALGORITHMS)[number];

/** Whether an algorithm signs with a secret the operator types (HMAC), with a key pair, or not at all. */
export function keyKind(algorithm: SigningAlgorithm): "secret" | "key_pair" | "none" {
  if (algorithm === "none") return "none";
  return algorithm.startsWith("HS") ? "secret" : "key_pair";
}

/** What the form holds: every value as typed, the switches as booleans. */
export type TokenFields = Readonly<{
  alg: SigningAlgorithm;
  /** `JWT`, `at+jwt`, or empty to leave `typ` out. */
  typ: string;
  kid: string;
  iss: string;
  sub: string;
  /** One audience, or several separated by spaces or commas. */
  aud: string;
  /** Minutes until `exp`; empty for a token that never expires. */
  lifetime: string;
  scope: string;
  azp: string;
  nonce: string;
  acr: string;
  /** Methods separated by spaces or commas (RFC 8176). */
  amr: string;
  name: string;
  email: string;
  emailVerified: boolean;
  notBeforeNow: boolean;
  authTimeNow: boolean;
  withJti: boolean;
  /** A JSON object of further claims, added last: one of the same name replaces the field's. */
  extra: string;
}>;

export type TokenDraft = Readonly<{ header: JsonObject; payload: JsonObject }>;

export type DraftResult =
  | Readonly<{ ok: true; draft: TokenDraft }>
  | Readonly<{ ok: false; errors: Readonly<Partial<Record<keyof TokenFields, string>>> }>;

const MOST_MINUTES = 366 * 24 * 60;

/**
 * The header and the payload `fields` describe, issued at `now` (milliseconds since the epoch), with `jti` as the
 * token's identifier when one is asked for. An empty field is left out, never sent as an empty string.
 */
export function draftToken(fields: TokenFields, now: number, jti: () => string): DraftResult {
  const errors: Partial<Record<keyof TokenFields, string>> = {};
  const issuedAt = Math.floor(now / 1000);

  const lifetime = fields.lifetime.trim();
  const minutes = lifetime === "" ? null : Number(lifetime);
  if (minutes !== null && (!Number.isInteger(minutes) || minutes < 1 || minutes > MOST_MINUTES)) {
    errors.lifetime = `A whole number of minutes, from 1 to ${String(MOST_MINUTES)}.`;
  }
  const iss = fields.iss.trim();
  if (iss.includes(":") && (/\s/.test(iss) || !URL.canParse(iss))) {
    errors.iss = "An issuer with a colon is a URI (RFC 7519 §4.1.1), with no spaces; this one is not.";
  }
  let extra: JsonObject = {};
  if (fields.extra.trim() !== "") {
    try {
      const parsed: unknown = JSON.parse(fields.extra);
      if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
        errors.extra = 'A JSON object, such as {"tenant": "acme"}.';
      } else {
        extra = parsed as JsonObject;
      }
    } catch {
      errors.extra = 'Not valid JSON. Write an object, such as {"tenant": "acme"}.';
    }
  }
  if (Object.keys(errors).length > 0) {
    return { ok: false, errors };
  }

  const audiences = list(fields.aud);
  const header = compact({ alg: fields.alg, typ: fields.typ.trim(), kid: fields.kid.trim() });
  const payload: JsonObject = {
    ...compact({
      iss,
      sub: fields.sub.trim(),
      aud: audiences.length > 1 ? audiences : audiences[0],
      exp: minutes === null ? undefined : issuedAt + minutes * 60,
      nbf: fields.notBeforeNow ? issuedAt : undefined,
      iat: issuedAt,
      jti: fields.withJti ? jti() : undefined,
      auth_time: fields.authTimeNow ? issuedAt : undefined,
      nonce: fields.nonce.trim(),
      acr: fields.acr.trim(),
      amr: list(fields.amr),
      azp: fields.azp.trim(),
      scope: list(fields.scope).join(" "),
      name: fields.name.trim(),
      email: fields.email.trim(),
      email_verified: fields.email.trim() === "" ? undefined : fields.emailVerified,
    }),
    // As written: an empty value here is the operator's choice, not a field left blank.
    ...extra,
  };

  return { ok: true, draft: { header, payload } };
}

/** What a JWS signs (RFC 7515 §5.1): the header and the payload, each as base64url of its JSON, joined by a dot. */
export function signingInput(draft: TokenDraft): string {
  return `${base64url(JSON.stringify(draft.header))}.${base64url(JSON.stringify(draft.payload))}`;
}

/** Bytes, or text as UTF-8, in base64url without padding (RFC 7515 §2). */
export function base64url(value: string | Uint8Array): string {
  const bytes = typeof value === "string" ? new TextEncoder().encode(value) : value;
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);

  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function list(value: string): string[] {
  return value.split(/[\s,]+/).filter((item) => item !== "");
}

/** `object` without the members left empty: an empty string, an empty list, or nothing at all. */
function compact(object: Record<string, unknown>): JsonObject {
  return Object.fromEntries(
    Object.entries(object).filter(
      ([, value]) => value !== undefined && value !== "" && !(Array.isArray(value) && value.length === 0),
    ),
  );
}
