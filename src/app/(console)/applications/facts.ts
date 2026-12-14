import type { Client } from "@/core/management/schemas";

/**
 * What an application is, in the words every page uses for it: whether it keeps a secret, whether it is yours, and
 * whether anybody vetted it. "Unvetted" is the one word for an application that registered itself with no initial
 * access token (`registration.access` `open`): nobody checked it, so it reaches only the APIs that accept it.
 */
export type Fact = "Confidential" | "Public" | "First-party" | "Third-party" | "Unvetted";

/** The facts of one application, in the order they are shown. */
export function factsOf(client: Pick<Client, "client_type" | "is_first_party" | "registration">): Fact[] {
  return [
    client.client_type === "confidential" ? "Confidential" : "Public",
    client.is_first_party ? "First-party" : "Third-party",
    ...(client.registration?.access === "open" ? (["Unvetted"] as const) : []),
  ];
}

/** What each fact means, one line each, as the list explains them under its table. */
export const FACT_MEANINGS: Readonly<Record<Fact, string>> = {
  Confidential: "Runs on a server and keeps a secret: it proves who it is with its client secret.",
  Public:
    "Runs in a browser, on a phone or on a device, so it cannot keep a secret. It proves nothing about itself; PKCE protects its sign-ins.",
  "First-party": "Yours. It may skip the consent screen and can be granted the Management API.",
  "Third-party":
    "Someone else's. People always see the consent screen, and it never reaches a system API. Fixed once created.",
  Unvetted:
    "Registered itself with no access token, so nobody has checked it. It reaches only the APIs that accept unvetted applications, and its consent screen warns people.",
};

export const FACTS = Object.keys(FACT_MEANINGS) as Fact[];
