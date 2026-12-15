import type { ConsequenceDialogContent as DialogContent } from "@/components/app/consequence-action";
import { formatDate } from "@/core/connections";
import { KEY_SET_CACHE_SECONDS, shortKid, spanWords } from "@/core/keys";
import type { EncryptionKey, SamlKey, SigningKey, SigningKeyRevocationPreview } from "@/core/management/schemas";

/**
 * What the Keys page says, apart from React so it is tested on its own: each key's row in words, and each dialog's
 * content (what happens, what stops, what keeps working), from the keys as Clavia lists them. Clavia's rules are
 * docs/design/signing-key-rotation.md's: next → active → retired, revoked at once, a retired key published until its
 * tokens expire.
 */

type Key = Pick<SigningKey, "kid" | "created_at">;

/** What a signing key does now, in the words of the row's "What it does". */
export function signingKeyDoes(
  key: Pick<SigningKey, "status" | "created_at" | "activated_at" | "retired_at" | "revoked_at">,
  now: number,
): string {
  switch (key.status) {
    case "next":
      return `Published ${spanWords(now - Date.parse(key.created_at))} ago; signs nothing yet`;
    case "active":
      return `Signs every token since ${formatDate(key.activated_at ?? key.created_at)}`;
    case "retired":
      return key.retired_at === null ? "Signs nothing" : `Stopped signing ${formatDate(key.retired_at)}`;
    case "revoked":
      return key.revoked_at === null ? "Revoked" : `Revoked ${formatDate(key.revoked_at)}; verifies nothing`;
  }
}

/** When a key leaves the published key set, or left it; null for the next and the active key, which stay. */
export function signingKeyLeaves(
  key: Pick<SigningKey, "status" | "published" | "published_until" | "revoked_at">,
): string | null {
  if (key.status === "revoked") {
    const left = key.revoked_at ?? key.published_until;
    return left === null ? "Left the key set" : `Left the key set ${formatDate(left)}`;
  }
  if (key.status !== "retired" || key.published_until === null) {
    return null;
  }

  return key.published ? `Leaves the key set ${formatDate(key.published_until)}` : "Left the key set";
}

/**
 * The routine rotation: the next key, which relying parties have had published, signs; the active key retires and stays
 * published until its tokens expire, which Clavia dates (`retires_until`: when it would leave the key set, were the keys
 * rotated now). With no next key, a fresh one signs at once, which relying parties that pin keys do not have yet. A next
 * key younger than relying parties keep the key set is said to be so.
 */
export function rotateDialog({
  active,
  next,
  now,
}: {
  active: Key & Pick<SigningKey, "retires_until">;
  next: Key | null;
  now: number;
}): DialogContent {
  // The list only gives it (a key a rotation returns has none), and only on the active key.
  const until = active.retires_until ?? null;
  const retires =
    until === null
      ? `${shortKid(active.kid)} retires: still published, it verifies the tokens it signed until they expire.`
      : `${shortKid(active.kid)} retires: still published until ${formatDate(until)}, it verifies the tokens it signed until they expire.`;
  const requirement = "Needs create:signing_keys: you hold it.";

  if (next === null) {
    return {
      title: "Rotate the signing key?",
      children: "There is no next key, so a fresh key that nobody has seen yet starts signing at once.",
      steps: [
        "A fresh key becomes the active key and signs every new token.",
        retires,
        "A new next key is published, for the next rotation.",
      ],
      stops:
        "The fresh key's tokens, at relying parties that pin keys, until they add it. Those that read the key set again on an unknown key find it at once.",
      keeps: "Every token already issued, every session and sign-in.",
      requirement,
      confirmLabel: "Rotate",
    };
  }
  const published = now - Date.parse(next.created_at);
  const young = published < KEY_SET_CACHE_SECONDS * 1000;

  return {
    title: "Rotate the signing key?",
    children: `The routine change: the next key, published ${spanWords(published)} ago, starts signing.`,
    steps: [
      `${shortKid(next.kid)} becomes the active key and signs every new token.`,
      retires,
      "A new next key is published, for the next rotation.",
    ],
    stops: young
      ? `The new tokens, at relying parties still holding a copy of the key set without ${shortKid(next.kid)}, until they read it again (up to an hour).`
      : "Nothing. The current key keeps verifying the tokens it signed until they expire.",
    keeps: "Every token, session and sign-in.",
    requirement,
    confirmLabel: "Rotate",
  };
}

/**
 * How many live access tokens a revocation would revoke, as Clavia counts them when the dialog opens
 * (`GET /signing-keys/{kid}/revocation`): being counted, counted, or not (the dialog then says it without a number).
 */
export type RevocationCount =
  | Readonly<{ status: "counting" }>
  | Readonly<{ status: "counted"; tokens: SigningKeyRevocationPreview["access_tokens"] }>
  | Readonly<{ status: "failed" }>;

/** An estimate as it is said: two significant figures past ten, "about 1,900" for 1,890. */
function about(count: number): string {
  return (count < 10 ? count : Number(count.toPrecision(2))).toLocaleString("en");
}

/**
 * The tokens a revocation revokes, in words: those recorded with the key's ID exactly ("12 tokens"), those recorded
 * before Clavia kept it, found by when the key signed, as an estimate ("about 1,900 tokens"), or both ("12 tokens, and
 * about 1,900 older ones"). Null when there are none.
 */
export function tokensRevoked({ exact, estimated }: SigningKeyRevocationPreview["access_tokens"]): string | null {
  const counted = `${exact.toLocaleString("en")} ${exact === 1 ? "token" : "tokens"}`;
  if (estimated === 0) return exact === 0 ? null : counted;
  if (exact === 0) return `about ${about(estimated)} ${estimated === 1 ? "token" : "tokens"}`;

  return `${counted}, and about ${about(estimated)} older ${estimated === 1 ? "one" : "ones"}`;
}

/** The count in brackets after "the JWT access tokens it signed", as far as it is known: " (12 tokens)". */
function countWords(count: RevocationCount): string {
  switch (count.status) {
    case "counting":
      return " (counting them…)";
    case "failed":
      return "";
    case "counted":
      return ` (${tokensRevoked(count.tokens) ?? "none"})`;
  }
}

/** Whether Clavia counted nothing live for the key: no access token to refuse, the operator's session's included. */
const nothingLive = (count: RevocationCount) => count.status === "counted" && tokensRevoked(count.tokens) === null;

/**
 * Rotate and revoke, for a key that may be exposed: a fresh key signs, never the next key (whatever exposed the active
 * key may have exposed it), and both are revoked at once. The word to type is "revoke", following the dashboard's typed
 * confirmations as the design draws this one (the canvas board `KeyRotateRevoke`).
 */
export function rotateAndRevokeDialog({
  active,
  next,
  count,
}: {
  active: Key;
  next: Key | null;
  /** What revoking the active key revokes: the next key signed nothing. */
  count: RevocationCount;
}): DialogContent {
  const exposed = next === null ? 1 : 2;
  const named =
    next === null
      ? `${shortKid(active.kid)} (active) is revoked and leaves the key set now.`
      : `${shortKid(active.kid)} (active) and ${shortKid(next.kid)} (next) are revoked and leave the key set now.`;

  return {
    title: "A key may be exposed: rotate and revoke?",
    children:
      "Only when someone may hold a private key. A fresh key signs from now on, and the exposed keys are pulled at once.",
    irreversible: true,
    steps: [
      "A fresh key, never published, becomes the active key.",
      named,
      "A new next key is published, for the next rotation.",
      "Applications and APIs that cached the key set refuse the revoked keys' tokens once they read it again (up to an hour).",
    ],
    stops: nothingLive(count)
      ? `The ID tokens ${shortKid(active.kid)} signed; every JWT access token it signed has expired.`
      : `The JWT access tokens ${shortKid(active.kid)} signed that have not expired yet${countWords(count)}, refused by Clavia at once, and the ID tokens it signed. Your own dashboard session too, if the Management API takes JWT access tokens: you will be asked to sign in again.`,
    keeps: "Sessions and refresh tokens: applications get new tokens, signed by the fresh key, on their next refresh.",
    requirement: "Needs create:signing_keys and delete:signing_keys: you hold both.",
    confirmWord: "revoke",
    confirmLabel: exposed === 1 ? "Rotate and revoke 1 key" : "Rotate and revoke 2 keys",
  };
}

/**
 * Revoking a retired key, which still verifies what it signed until it leaves the key set, with how many live access
 * tokens it takes along.
 */
export function revokeDialog(key: Pick<SigningKey, "kid" | "retired_at">, count: RevocationCount): DialogContent {
  const name = shortKid(key.kid);

  return {
    title: `Revoke ${name}?`,
    children: `${key.retired_at === null ? "It is retired" : `It retired on ${formatDate(key.retired_at)}`} and still verifies the tokens it signed. Revoke it only if it may be exposed.`,
    irreversible: true,
    stops: nothingLive(count)
      ? `Nothing live: every JWT access token ${name} signed has expired. APIs stop accepting its signature once they read the key set again (up to an hour).`
      : `The JWT access tokens ${name} signed that have not expired yet${countWords(count)}: Clavia refuses them at once, and APIs once they read the key set again (up to an hour). Your own dashboard session too, if this key signed it: you will be asked to sign in again.`,
    keeps: "Everything signed by the active key.",
    requirement: "Needs delete:signing_keys: you hold it.",
    confirmWord: "revoke",
    confirmLabel: "Revoke key",
  };
}

/** A next signing key for a server that has none: published now, promoted by the next rotation. */
export function prepareNextDialog(): DialogContent {
  return {
    title: "Prepare a next key?",
    children:
      "A new key is published in the key set from now on, with its certificate, and signs nothing until the next rotation promotes it. Give it to relying parties that pin keys or certificates before you rotate.",
    requirement: "Needs create:signing_keys: you hold it.",
    confirmLabel: "Prepare next key",
  };
}

/** An encryption key's place, as its row's state says it. */
export function encryptionState(key: Pick<EncryptionKey, "status" | "decrypts">): string {
  switch (key.status) {
    case "next":
      return "Next";
    case "active":
      return "Active";
    case "retired":
      return key.decrypts ? "Retired" : "Retired, opens nothing";
  }
}

/** The encryption key's rotation, apart from the signing keys'. */
export function rotateEncryptionDialog({
  active,
  next,
  now,
}: {
  active: Pick<EncryptionKey, "kid"> | null;
  next: Pick<EncryptionKey, "kid" | "created_at"> | null;
  now: number;
}): DialogContent {
  const replaced =
    active === null
      ? null
      : `${shortKid(active.kid)} leaves the key set, and still opens requests for its grace period (a week by default).`;

  return {
    title: "Rotate the encryption key?",
    children:
      next === null
        ? "There is no next key, so a fresh key takes over at once."
        : `The next key, published ${spanWords(now - Date.parse(next.created_at))} ago, becomes the one applications encrypt to.`,
    steps: [
      next === null
        ? "A fresh key becomes active: applications encrypt their requests to it."
        : `${shortKid(next.kid)} becomes active: applications encrypt their requests to it.`,
      ...(replaced === null ? [] : [replaced]),
      "A new next key is published, for the next rotation.",
    ],
    stops: "Nothing. A request encrypted to a key set an application cached is still opened.",
    keeps: "The signing keys, every token and sign-in.",
    requirement: "Needs create:signing_keys: you hold it.",
    confirmLabel: "Rotate encryption key",
  };
}

/** A next encryption key for a server that has none. */
export function prepareNextEncryptionDialog(): DialogContent {
  return {
    title: "Prepare a next encryption key?",
    children:
      "A new key is published in the key set from now on, so applications may encrypt to it, and the next rotation makes it active.",
    requirement: "Needs create:signing_keys: you hold it.",
    confirmLabel: "Prepare next key",
  };
}

const SAML_PLACES = { current: "Current", next: "Next", retired: "Retired" } as const;

/** A SAML key's place in its rollover. */
export function samlPlace(key: Pick<SamlKey, "status">): string {
  return SAML_PLACES[key.status];
}

/** What a SAML key is for. */
export function samlUse(key: Pick<SamlKey, "usage">): string {
  return key.usage === "signing" ? "Signs requests" : "Opens encrypted assertions";
}

/**
 * One step of the SAML rollover, which goes in steps rather than a swap: the first pair, then a next pair published
 * beside the current one, then, once identity providers have had time to read it, the next pair promoted.
 */
export function rotateSamlDialog(keys: readonly Pick<SamlKey, "status">[]): DialogContent {
  const requirement = "Needs create:signing_keys: you hold it.";
  if (keys.length === 0) {
    return {
      title: "Generate the SAML keys?",
      children:
        "Clavia makes the first pair, current at once: one key signs requests to identity providers, one opens the assertions they encrypt.",
      requirement,
      confirmLabel: "Generate keys",
    };
  }
  if (keys.some((key) => key.status === "next")) {
    return {
      title: "Promote the next SAML keys?",
      children:
        "A next pair is published beside the current one. Once its overlap has passed (14 days by default), this step makes it current.",
      steps: [
        "The next pair becomes current: it signs requests and opens assertions.",
        "The pair it replaces retires; its encryption key still opens assertions for as long again.",
        "Before the overlap has passed, nothing changes.",
      ],
      stops:
        "Sign-ins at identity providers that pinned the current certificates by hand, until they take the new ones.",
      keeps: "Identity providers that read this server's metadata, and every sign-in method's settings.",
      requirement,
      confirmLabel: "Take the step",
    };
  }

  return {
    title: "Start a rotation of the SAML keys?",
    children: "The rotation takes steps. This one publishes a next pair beside the current one, used for nothing yet.",
    steps: [
      "A next pair is published in this server's metadata, beside the current pair.",
      "Identity providers that read the metadata learn it; those that pinned certificates by hand need the new ones.",
      "A later step, once the overlap has passed, makes it current.",
    ],
    stops: "Nothing yet.",
    keeps: "Every sign-in: the current pair stays in use.",
    requirement,
    confirmLabel: "Take the step",
  };
}
