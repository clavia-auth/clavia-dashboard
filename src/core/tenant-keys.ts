import type { KeyReferences, TenantKeys } from "@/core/management/schemas";

/**
 * A tenant's keys at the instance's key management service (Clavia 0.21, clavia's `docs/guides/tenants.md`, *Keys at
 * the provider*): the system tenant's operators name another tenant's keys there, by usage, instead of the tenant's own
 * keys in Clavia's database. A usage at the provider stays there: there is no way back.
 */

/** A usage as the Management API names it. */
export type KeyUsage = keyof TenantKeys;

/**
 * What the page changes in one go: a usage, or the SAML pair, which Clavia takes only together (both keys, and a next
 * key for both or neither).
 */
export type KeyKind = "signing" | "encryption" | "saml";

/** Which provider a kind is kept at: the signing backend's (`CLAVIA_SIGNING_BACKEND`) or the SAML one's. */
export type Backend = "signing" | "saml";

export type KeyKindDescription = Readonly<{
  kind: KeyKind;
  label: string;
  /** The label within a sentence: "signing keys", "SAML keys". */
  noun: string;
  what: string;
  usages: readonly KeyUsage[];
  backend: Backend;
}>;

export const KEY_KINDS: readonly KeyKindDescription[] = [
  {
    kind: "signing",
    label: "Signing keys",
    noun: "signing keys",
    what: "Sign its tokens; published in its key set.",
    usages: ["signing"],
    backend: "signing",
  },
  {
    kind: "encryption",
    label: "Encryption keys",
    noun: "encryption keys",
    what: "Decrypt the request objects its clients encrypt to it.",
    usages: ["encryption"],
    backend: "signing",
  },
  {
    kind: "saml",
    label: "SAML keys",
    noun: "SAML keys",
    what: "Sign its SAML requests and decrypt the assertions it receives, as one pair.",
    usages: ["saml_signing", "saml_encryption"],
    backend: "saml",
  },
];

/** A usage's words, where a form names one key of a pair. */
export const USAGE_LABELS: Readonly<Record<KeyUsage, string>> = {
  signing: "Signing key",
  encryption: "Encryption key",
  saml_signing: "SAML signing key",
  saml_encryption: "SAML encryption key",
};

export function keyKind(kind: string): KeyKindDescription | undefined {
  return KEY_KINDS.find((description) => description.kind === kind);
}

/** Whether the tenant's keys of this kind are at the provider: every usage of it named there. */
export function atProvider(keys: TenantKeys, kind: KeyKindDescription): boolean {
  return kind.usages.every((usage) => keys[usage] !== null);
}

/**
 * Whether this instance keeps a backend's keys at a provider, as the system tenant's own key lists tell: with a remote
 * backend Clavia lists the system tenant's keys nowhere (`409`, the provider holds them). `undefined` when the operator
 * cannot read those lists: the page then offers, and Clavia answers.
 */
export type Providers = Readonly<Record<Backend, boolean | undefined>>;

/** Whether a kind's keys can be named at the provider on this instance; `undefined` when it is not known. */
export function providerAvailable(kind: KeyKindDescription, providers: Providers): boolean | undefined {
  return providers[kind.backend];
}

/** What the provider calls one key version: 1 to 512 visible ASCII characters (the contract's `KeyReference`). */
export const KEY_REFERENCE = /^[!-~]{1,512}$/;

/** The retired references as typed, one a line (or separated by spaces), empty lines left out. */
export function referenceList(text: string): string[] {
  return text
    .split(/\s+/)
    .map((reference) => reference.trim())
    .filter((reference) => reference !== "");
}

/** The references a usage holds, as the form shows them: the active one, the next one, the retired ones a line each. */
export function referenceFields(references: KeyReferences | null): { active: string; next: string; retired: string } {
  return {
    active: references?.active ?? "",
    next: references?.next ?? "",
    retired: (references?.retired ?? []).join("\n"),
  };
}
