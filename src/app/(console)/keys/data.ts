import "server-only";

import { unstable_rethrow } from "next/navigation";
import { cache } from "react";

import { isManagementError } from "@/core/management/errors";
import type { EncryptionKey, SamlKey, SigningKey } from "@/core/management/schemas";
import { load } from "@/server/load";
import { signedIn } from "@/server/operator";

/**
 * Keys as Clavia lists them, or the reason it does not: with a key management service holding them (a remote signing
 * backend), the Management API answers `409` with a sentence saying so, which the tab shows in place of the list.
 */
export type Listed<T> =
  Readonly<{ kind: "listed"; keys: readonly T[] }> | Readonly<{ kind: "elsewhere"; message: string }>;

async function listed<T>(read: Promise<T[]>): Promise<Listed<T>> {
  try {
    return { kind: "listed", keys: await load(read) };
  } catch (error) {
    unstable_rethrow(error);
    if (isManagementError(error, "conflict")) {
      return { kind: "elsewhere", message: error.message };
    }
    throw error;
  }
}

/** Each list read once per request: the tabs' counts and the open tab share it. */
export const signingKeys = cache(async (): Promise<Listed<SigningKey>> => {
  const { api } = await signedIn();
  return listed(api.signingKeys.list());
});

export const encryptionKeys = cache(async (): Promise<Listed<EncryptionKey>> => {
  const { api } = await signedIn();
  return listed(api.encryptionKeys.list());
});

export const samlKeys = cache(async (): Promise<Listed<SamlKey>> => {
  const { api } = await signedIn();
  return listed(api.samlKeys.list());
});

/** How many keys each tab holds, for the tabs; undefined where a key management service holds them. */
export type KeyCounts = Readonly<{ signing?: number; encryption?: number; saml?: number }>;

const count = (listed: Listed<unknown>) => (listed.kind === "listed" ? listed.keys.length : undefined);

/** The three lists' sizes, each list read once per request and shared with the open tab. */
export async function keyCounts(): Promise<KeyCounts> {
  const [signing, encryption, saml] = await Promise.all([signingKeys(), encryptionKeys(), samlKeys()]);

  return { signing: count(signing), encryption: count(encryption), saml: count(saml) };
}

/** The moment this render reads the keys at, so every "for 31 days" on the page agrees. */
export const renderedAt = cache(() => Date.now());
