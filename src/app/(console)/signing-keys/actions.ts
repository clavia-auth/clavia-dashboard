"use server";

import { refresh } from "next/cache";
import { z } from "zod";

import { type ActionState, parse, perform } from "@/server/actions";

/** The first characters of a key's id, enough to tell keys apart in a sentence. */
const short = (kid: string) => `${kid.slice(0, 8)}…`;

/** The next key signs from now on; the one it replaces stays published for the grace period; a new next key is made. */
export async function rotateSigningKey(): Promise<ActionState> {
  return perform(async ({ api }) => {
    const { active, next } = await api.signingKeys.rotate();
    refresh();

    return `Key rotated. ${short(active.kid)} signs from now on; ${short(next.kid)} is the next key.`;
  });
}

/**
 * For a key that may be compromised: a fresh key signs from now on, and the active and next keys are revoked at
 * once, with the JWT access tokens they signed.
 */
export async function rotateAndRevokeSigningKey(): Promise<ActionState> {
  return perform(async ({ api }) => {
    const { active, revoked } = await api.signingKeys.rotate({ revoke: true });
    refresh();

    const names = revoked.map((key) => short(key.kid)).join(" and ");
    return `${revoked.length === 1 ? "Key" : "Keys"} ${names} revoked. ${short(active.kid)} signs from now on.`;
  });
}

/** A next key for a server that has none: published from now on, promoted by the next rotation. */
export async function prepareNextSigningKey(): Promise<ActionState> {
  return perform(async ({ api }) => {
    const next = await api.signingKeys.prepareNext();
    refresh();

    return `Next key ${short(next.kid)} published. The next rotation promotes it.`;
  });
}

/** Revokes a retired key at once: it leaves the key set, and Clavia refuses the JWT access tokens it signed. */
export async function revokeSigningKey(kid: string): Promise<ActionState> {
  const parsed = parse(z.string().min(1).max(64), kid);
  if (!parsed.ok) return parsed.state;

  return perform(async ({ api }) => {
    await api.signingKeys.revoke(parsed.data);
    refresh();

    return `Key ${short(parsed.data)} revoked. It has left the key set.`;
  });
}

/** What one step of the SAML rollover did, in the operator's words. */
const SAML_STEPS = {
  generated: "SAML keys generated. They are current at once.",
  introduced:
    "A next SAML key pair is published beside the current one. Promote it once identity providers have read it.",
  waiting: "Nothing changed: the next pair cannot be promoted yet.",
  promoted: "The next SAML key pair is current. The pair it replaced is retired.",
} as const;

/** One step of the service provider's key rollover: generate, introduce a next pair, wait, or promote it. */
export async function rotateSamlKeys(): Promise<ActionState> {
  return perform(async ({ api }) => {
    const rotation = await api.samlKeys.rotate();
    refresh();

    return SAML_STEPS[rotation.step];
  });
}
