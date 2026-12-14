/**
 * Reading a JSON Web Token without trusting it: its parts decoded (RFC 7515 §7.1, RFC 7516 §7.1), its registered
 * claims named, its times read. Nothing here verifies a signature: what a decoded token says is what it claims,
 * not what is true. Pure, so the JWT tool runs it in the browser and the Session tool on the server.
 */

export type JsonObject = Readonly<Record<string, unknown>>;

/** One claim of a payload or one parameter of a header, with what the specifications say it means. */
export type Claim = Readonly<{
  name: string;
  value: unknown;
  /** What it means, for a registered name; null for one of the issuer's own. */
  description: string | null;
  /** For a NumericDate (`exp`, `iat`, `nbf`, `auth_time`): when, in milliseconds since the epoch. */
  time: number | null;
}>;

/** Where a token stands in time: before `nbf`, after `exp`, between, or without either. */
export type Validity = "valid" | "expired" | "not_yet_valid" | "unbounded";

export type DecodedJws = Readonly<{
  kind: "jws";
  /** The three parts as they were given, base64url. */
  parts: Readonly<{ header: string; payload: string; signature: string }>;
  header: JsonObject;
  headerClaims: readonly Claim[];
  /** The payload as JSON when it is a JSON object, otherwise as text (a JWS may sign anything). */
  payload: JsonObject | string;
  claims: readonly Claim[];
  validity: Validity;
}>;

export type DecodedJwe = Readonly<{
  kind: "jwe";
  /** The five parts as they were given: header, encrypted key, IV, ciphertext, tag. */
  parts: readonly string[];
  header: JsonObject;
  headerClaims: readonly Claim[];
}>;

export type Undecodable = Readonly<{ kind: "invalid"; reason: string }>;

export type DecodedToken = DecodedJws | DecodedJwe | Undecodable;

const HEADER_PARAMETERS: Readonly<Record<string, string>> = {
  alg: "Algorithm the token is signed or its key encrypted with",
  enc: "Algorithm the content is encrypted with",
  typ: "Type of the whole token",
  cty: "Type of the content",
  kid: "Key the signer used, among its published keys",
  jku: "Address of the signer's key set",
  jwk: "The signer's public key itself",
  x5u: "Address of the signer's certificate",
  x5c: "The signer's certificate chain",
  x5t: "SHA-1 thumbprint of the signer's certificate",
  "x5t#S256": "SHA-256 thumbprint of the signer's certificate",
  crit: "Extensions the reader must understand",
  zip: "Compression of the content before encryption",
};

const CLAIMS: Readonly<Record<string, string>> = {
  iss: "Issuer: who made the token",
  sub: "Subject: whom it is about",
  aud: "Audience: who it is for",
  exp: "Expires at",
  nbf: "Not valid before",
  iat: "Issued at",
  jti: "Token's unique identifier",
  client_id: "Client the token was issued to",
  azp: "Authorized party: the client it was issued to",
  scope: "Scopes granted",
  auth_time: "When the person signed in",
  acr: "Authentication context: how strongly they signed in",
  amr: "Authentication methods used",
  sid: "Session at the issuer",
  nonce: "Value tying the ID token to the sign-in request",
  at_hash: "Hash of the access token issued with it",
  c_hash: "Hash of the authorization code issued with it",
  cnf: "Key the token is bound to (DPoP, mTLS)",
  act: "Party acting on the subject's behalf",
  may_act: "Party allowed to act on the subject's behalf",
  roles: "Roles of the subject",
  groups: "Groups of the subject",
  entitlements: "Entitlements of the subject",
  name: "Full name",
  given_name: "Given name",
  family_name: "Family name",
  preferred_username: "Preferred username",
  email: "Email address",
  email_verified: "Whether the email address was verified",
  picture: "Picture's address",
  locale: "Locale",
  zoneinfo: "Time zone",
  updated_at: "When the profile last changed",
};

const TIMES = new Set(["exp", "nbf", "iat", "auth_time", "updated_at"]);

const BASE64URL = /^[A-Za-z0-9_-]*$/;

/**
 * `input` decoded, at `now` (milliseconds since the epoch) for its validity. Whitespace around it and a leading
 * `Bearer ` are ignored, as a token is often copied with them.
 */
export function decodeToken(input: string, now: number): DecodedToken {
  const token = input.trim().replace(/^bearer\s+/i, "");
  if (token === "") {
    return { kind: "invalid", reason: "Paste a token to decode it." };
  }
  const parts = token.split(".");
  if (parts.length !== 3 && parts.length !== 5) {
    return {
      kind: "invalid",
      reason: `A JWT has three parts separated by dots (five when it is encrypted); this has ${String(parts.length)}.`,
    };
  }
  const malformed = parts.findIndex((part) => !BASE64URL.test(part));
  if (malformed !== -1) {
    return { kind: "invalid", reason: `Part ${String(malformed + 1)} holds characters base64url does not use.` };
  }

  const header = jsonObject(parts[0] ?? "");
  if (header === null) {
    return { kind: "invalid", reason: "The header is not a JSON object." };
  }
  const headerClaims = describe(header, HEADER_PARAMETERS);

  if (parts.length === 5) {
    return { kind: "jwe", parts, header, headerClaims };
  }

  const [encodedHeader = "", encodedPayload = "", signature = ""] = parts;
  const text = utf8(encodedPayload);
  if (text === null) {
    return { kind: "invalid", reason: "The payload is not base64url-encoded text." };
  }
  const payload = jsonObject(encodedPayload) ?? text;

  return {
    kind: "jws",
    parts: { header: encodedHeader, payload: encodedPayload, signature },
    header,
    headerClaims,
    payload,
    claims: typeof payload === "string" ? [] : describe(payload, CLAIMS),
    validity: typeof payload === "string" ? "unbounded" : validity(payload, now),
  };
}

/** Where `payload` stands at `now`, by its `nbf` and `exp`. */
export function validity(payload: JsonObject, now: number): Validity {
  const notBefore = numericDate(payload.nbf);
  const expires = numericDate(payload.exp);
  if (notBefore !== null && now < notBefore) return "not_yet_valid";
  if (expires !== null && now >= expires) return "expired";
  return notBefore === null && expires === null ? "unbounded" : "valid";
}

function describe(object: JsonObject, names: Readonly<Record<string, string>>): Claim[] {
  return Object.entries(object).map(([name, value]) => ({
    name,
    value,
    description: Object.hasOwn(names, name) ? (names[name] ?? null) : null,
    time: names === CLAIMS && TIMES.has(name) ? numericDate(value) : null,
  }));
}

/** A NumericDate (RFC 7519 §2: seconds since the epoch) in milliseconds, or null when it is not one. */
function numericDate(value: unknown): number | null {
  // A Date holds ±8.64e15 milliseconds (ECMA-262 §21.4.1.22): past that, a time cannot be shown.
  return typeof value === "number" && Math.abs(value * 1000) <= 8.64e15 ? value * 1000 : null;
}

function jsonObject(part: string): JsonObject | null {
  const text = utf8(part);
  if (text === null) return null;
  try {
    const value: unknown = JSON.parse(text);
    return typeof value === "object" && value !== null && !Array.isArray(value) ? (value as JsonObject) : null;
  } catch {
    return null;
  }
}

function utf8(part: string): string | null {
  if (part.length % 4 === 1) return null;
  try {
    const binary = atob(
      part
        .replace(/-/g, "+")
        .replace(/_/g, "/")
        .padEnd(Math.ceil(part.length / 4) * 4, "="),
    );
    const bytes = Uint8Array.from(binary, (character) => character.charCodeAt(0));
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return null;
  }
}

const TYPES: Readonly<Record<string, string>> = {
  jwt: "a JSON Web Token; Clavia's ID tokens",
  "at+jwt": "an access token (RFC 9068)",
  "logout+jwt": "a logout token",
  "dpop+jwt": "a DPoP proof (RFC 9449)",
  "oauth-authz-req+jwt": "a request object (RFC 9101)",
};

/**
 * What a header's `typ` says the token is (RFC 8725 §3.11), in words; null for a type this does not know. Media types
 * compare without case, and `application/` may be left off (RFC 7515 §4.1.9).
 */
export function typeMeaning(typ: unknown): string | null {
  if (typeof typ !== "string") return null;
  const name = typ.toLowerCase().replace(/^application\//, "");

  return Object.hasOwn(TYPES, name) ? (TYPES[name] ?? null) : null;
}
