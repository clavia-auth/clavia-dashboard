import type { SigningKey } from "@/core/management/schemas";

/**
 * How long a relying party may keep Clavia's key set before reading it again: the `Cache-Control` max-age Clavia
 * serves the JWKS with (`PublishSigningKeys::CACHE_MAX_AGE`). A next key published for less than that may be missing
 * from a copy still in use, so rotating then may hand out tokens a relying party cannot verify yet.
 */
export const KEY_SET_CACHE_SECONDS = 3600;

/**
 * A key's ID as a sentence names it: its first and last four characters, enough to tell keys apart and to match the
 * full ID shown beside it. A short ID is shown whole.
 */
export function shortKid(kid: string): string {
  return kid.length <= 12 ? kid : `${kid.slice(0, 4)}…${kid.slice(-4)}`;
}

/**
 * A certificate's SHA-256 fingerprint as identity providers show it: upper-case hex, a colon between each byte.
 * Clavia gives it as lower-case hex.
 */
export function fingerprint(hex: string): string {
  return (hex.toUpperCase().match(/[0-9A-F]{2}/g) ?? []).join(":");
}

/** A fingerprint shortened for a table: its first and last two bytes. */
export function shortFingerprint(hex: string): string {
  const bytes = fingerprint(hex).split(":");

  return bytes.length <= 4 ? bytes.join(":") : `${bytes.slice(0, 2).join(":")}:…:${bytes.slice(-2).join(":")}`;
}

/** A span of time in the largest whole unit that fits: "31 days", "1 day", "5 hours", "under a minute". */
export function spanWords(milliseconds: number): string {
  const minutes = Math.floor(milliseconds / 60_000);
  const hours = Math.floor(minutes / 60);
  const days = Math.floor(hours / 24);
  const plural = (count: number, unit: string) => `${count} ${unit}${count === 1 ? "" : "s"}`;

  if (days >= 1) return plural(days, "day");
  if (hours >= 1) return plural(hours, "hour");
  if (minutes >= 1) return plural(minutes, "minute");

  return "under a minute";
}

/** One line of the signing keys' posture: what is true of the rotation now, and whether to act first. */
export type SigningPosture = Readonly<{
  state: "in-place" | "attention";
  title: string;
  body: string;
  /** No next key: preparing one is the thing to do before rotating. */
  prepareNext: boolean;
}>;

/**
 * Whether the next rotation is safe, from the keys as Clavia lists them: a next key published for longer than relying
 * parties keep the key set is in place; one younger than that, or none at all beside an active key, needs attention.
 * With no active key there is nothing to rotate, which the empty list says instead. `now` is the render's clock.
 */
export function signingPosture(
  keys: readonly Pick<SigningKey, "status" | "created_at">[],
  now: number,
): SigningPosture | null {
  if (!keys.some((key) => key.status === "active")) {
    return null;
  }
  const next = keys.find((key) => key.status === "next");
  if (next === undefined) {
    return {
      state: "attention",
      title: "There is no next key",
      body: "Rotating now puts a key nobody has seen in charge: relying parties that pin keys refuse its tokens until they add it. Prepare a next key first, and rotate once they have it.",
      prepareNext: true,
    };
  }
  const published = Math.max(0, now - Date.parse(next.created_at));
  const span = spanWords(published);
  if (published < KEY_SET_CACHE_SECONDS * 1000) {
    return {
      state: "attention",
      title: `The next key was published ${span} ago`,
      body: "Relying parties may still hold a copy of the key set without it, for up to an hour. Rotate once it has been out longer.",
      prepareNext: false,
    };
  }

  return {
    state: "in-place",
    title: `The next key has been published for ${span}`,
    body: `Relying parties that read the key set have it already; those that pin keys have had ${span} to add it before it signs.`,
    prepareNext: false,
  };
}
