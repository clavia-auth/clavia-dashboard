"use server";

import type { Route } from "next";
import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import { SIGNING_KEY_REVOKED } from "@/components/app/signed-out-messages";
import type { ManagementApi } from "@/core/management/management-api";
import { shortKid } from "@/core/keys";
import { isManagementError } from "@/core/management/errors";
import { type ActionState, parse, perform } from "@/server/actions";

import type { RevocationCount } from "./words";

/**
 * Whether the operator's own token still works after a revocation. When the Management API issues JWT access tokens,
 * revoking a key revokes every one it signed, the dashboard session's own included; the token is never read here to
 * tell (only the Session tool may), so one cheap read asks Clavia instead. Only a `401` means it was revoked.
 */
async function ownTokenRevoked(api: ManagementApi): Promise<boolean> {
  try {
    await api.signingKeys.list();
    return false;
  } catch (error) {
    if (isManagementError(error, "unauthenticated")) {
      return true;
    }
    throw error;
  }
}

/**
 * After a revocation that took the operator's own token: the signed-out page, saying why and to sign in again, rather
 * than the next page's `401` sending them to a sign-in that may fail for a few seconds while the dashboard learns the new
 * key. Otherwise the outcome, and the page re-rendered.
 */
function afterRevocation(outcome: ActionState, signedOut: boolean): ActionState {
  if (outcome.status === "success" && signedOut) {
    redirect(`/signed-out?reason=${SIGNING_KEY_REVOKED}` as Route);
  }

  return outcome;
}

/** The next key signs from now on; the one it replaces stays published for the grace period; a new next key is made. */
export async function rotateSigningKey(): Promise<ActionState> {
  return perform(async ({ api }) => {
    const { active, next } = await api.signingKeys.rotate();
    refresh();

    return `Key rotated. ${shortKid(active.kid)} signs from now on; ${shortKid(next.kid)} is the next key.`;
  });
}

/**
 * For a key that may be compromised: a fresh key signs from now on, and the active and next keys are revoked at
 * once, with the JWT access tokens they signed.
 */
export async function rotateAndRevokeSigningKey(): Promise<ActionState> {
  let signedOut = false;
  const outcome = await perform(async ({ api }) => {
    const { active, revoked } = await api.signingKeys.rotate({ revoke: true });
    signedOut = await ownTokenRevoked(api);
    if (!signedOut) {
      refresh();
    }

    const names = revoked.map((key) => shortKid(key.kid)).join(" and ");
    return `${revoked.length === 1 ? "Key" : "Keys"} ${names} revoked. ${shortKid(active.kid)} signs from now on.`;
  });

  return afterRevocation(outcome, signedOut);
}

/** A next key for a server that has none: published from now on, promoted by the next rotation. */
export async function prepareNextSigningKey(): Promise<ActionState> {
  return perform(async ({ api }) => {
    const next = await api.signingKeys.prepareNext();
    refresh();

    return `Next key ${shortKid(next.kid)} published. The next rotation promotes it.`;
  });
}

/** Revokes a retired key at once: it leaves the key set, and Clavia refuses the JWT access tokens it signed. */
export async function revokeSigningKey(kid: string): Promise<ActionState> {
  const parsed = parse(z.string().min(1).max(64), kid);
  if (!parsed.ok) return parsed.state;

  let signedOut = false;
  const outcome = await perform(async ({ api }) => {
    await api.signingKeys.revoke(parsed.data);
    signedOut = await ownTokenRevoked(api);
    if (!signedOut) {
      refresh();
    }

    return `Key ${shortKid(parsed.data)} revoked. It has left the key set.`;
  });

  return afterRevocation(outcome, signedOut);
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

/**
 * The next encryption key takes over; the one it replaces leaves the key set and still decrypts for its grace; a new
 * next key is made. Apart from the signing keys' rotation.
 */
export async function rotateEncryptionKey(): Promise<ActionState> {
  return perform(async ({ api }) => {
    const { active, next } = await api.encryptionKeys.rotate();
    refresh();

    return `Encryption key rotated. Clients encrypt to ${shortKid(active.kid)} from now on; ${shortKid(next.kid)} is the next key.`;
  });
}

/** A next encryption key for a server that has none: published from now on, promoted by the next rotation. */
export async function prepareNextEncryptionKey(): Promise<ActionState> {
  return perform(async ({ api }) => {
    const next = await api.encryptionKeys.prepareNext();
    refresh();

    return `Next encryption key ${shortKid(next.kid)} published. The next rotation promotes it.`;
  });
}

/**
 * How many live access tokens revoking the key now would revoke, for the revoke dialogs to say when they open: Clavia
 * counts them on demand (`GET /signing-keys/{kid}/revocation`), never with the list. `failed` when it could not, and
 * the dialog then says it without a number.
 */
export async function revocationCount(kid: string): Promise<RevocationCount> {
  const parsed = parse(z.string().min(1).max(64), kid);
  if (!parsed.ok) return { status: "failed" };

  let count: RevocationCount = { status: "failed" };
  await perform(async ({ api }) => {
    const preview = await api.signingKeys.previewRevocation(parsed.data);
    count = { status: "counted", tokens: preview.access_tokens };

    return "";
  });

  return count;
}
