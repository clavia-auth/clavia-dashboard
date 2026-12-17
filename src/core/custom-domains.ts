import { spanWords } from "@/core/keys";
import type { CustomDomain } from "@/core/management/schemas";

/**
 * A tenant's custom domains (Clavia 0.21, clavia's `docs/guides/custom-domains.md`): a host of its own its sign-in pages
 * are served on, proven by a `TXT` record, an issuer of its own once verified.
 */

/** How many custom domains Clavia keeps for a tenant at most: a twenty-first is refused (`409`). */
export const MAX_CUSTOM_DOMAINS = 20;

/**
 * How long a verified domain's record may stay missing before Clavia switches it off (`CustomDomain::LAPSE_AFTER_DAYS`):
 * `domains:check` looks for it daily, from the first time it is missing.
 */
export const LAPSE_AFTER_DAYS = 7;

const DAY = 24 * 3600 * 1000;

/**
 * A host name as Clavia takes one: two labels or more, each of letters, digits and inner hyphens, the last starting
 * with a letter, 253 characters at most, no trailing dot (the contract's `CustomDomainName`). Clavia keeps it in lower
 * case, and refuses its own domain and the hosts under it, which only it knows.
 */
export const DOMAIN_NAME = /^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]([a-z0-9-]{0,61}[a-z0-9])?$/;

/** A domain's state, as one of the design system's four, and the word for it. */
export type CustomDomainState = Readonly<{ state: "in-place" | "attention" | "recommended"; label: string }>;

/**
 * Pending (waiting for its record: nothing to fix, only to do), verified, verified with its record missing (still
 * serving, for a while), or lapsed (serving nothing until it is verified again).
 */
export function customDomainState(
  domain: Pick<CustomDomain, "status" | "failing_since">,
  now: number,
): CustomDomainState {
  switch (domain.status) {
    case "pending":
      return { state: "recommended", label: "Pending" };
    case "lapsed":
      return { state: "attention", label: "Lapsed" };
    case "verified":
      return domain.failing_since === null
        ? { state: "in-place", label: "Verified" }
        : { state: "attention", label: `Record missing for ${spanWords(now - Date.parse(domain.failing_since))}` };
  }
}

/** The same state in a list's cell, where how long is left to the domain's page. */
export function customDomainStateWord(domain: Pick<CustomDomain, "status" | "failing_since">): string {
  if (domain.status === "verified" && domain.failing_since !== null) return "Record missing";

  return { pending: "Pending", verified: "Verified", lapsed: "Lapsed" }[domain.status];
}

/** When a verified domain whose record went missing at `failingSince` stops serving, if the record stays missing. */
export function lapsesAt(failingSince: string): Date {
  return new Date(Date.parse(failingSince) + LAPSE_AFTER_DAYS * DAY);
}

/** What a domain's page says above everything else, when there is something to do. */
export type CustomDomainNotice = Readonly<{ tone: "info" | "attention" | "danger"; title: string; body: string }>;

export function customDomainNotice(
  domain: Pick<CustomDomain, "status" | "failing_since" | "lapsed_at">,
  now: number,
  formatDate: (at: Date) => string,
): CustomDomainNotice | null {
  switch (domain.status) {
    case "pending":
      return {
        tone: "info",
        title: "Not serving yet",
        body: "Publish the records below in the domain's zone, then verify it. Nothing is served on it until its TXT record is found.",
      };
    case "lapsed":
      return {
        tone: "danger",
        title:
          domain.lapsed_at === null
            ? "This domain lapsed"
            : `This domain lapsed on ${formatDate(new Date(domain.lapsed_at))}`,
        body: `Its TXT record was missing for ${LAPSE_AFTER_DAYS} days, so nothing is served on it. Publish the record again, then verify it.`,
      };
    case "verified":
      return domain.failing_since === null
        ? null
        : {
            tone: "attention",
            title: `Its TXT record has been missing for ${spanWords(now - Date.parse(domain.failing_since))}`,
            body: `The domain still serves. Clavia looks for the record every day; if it is still missing on ${formatDate(lapsesAt(domain.failing_since))}, the domain stops serving.`,
          };
  }
}

/** A DNS record to publish in the domain's zone, as the page lists it. */
export type DnsRecord = Readonly<{ type: "TXT" | "CNAME"; name: string; value: string; why: string }>;

/**
 * What the domain's zone needs: the `TXT` record that proves the tenant controls it, and, where the server names one,
 * the `CNAME` sending it to the server's edge. The `TXT` record stays: Clavia looks for it every day.
 */
export function recordsToPublish(
  domain: Pick<CustomDomain, "domain" | "verification" | "cname_target">,
): readonly DnsRecord[] {
  return [
    {
      type: "TXT",
      name: domain.verification.name,
      value: domain.verification.value,
      why: "Proves the tenant controls the domain. Keep it: Clavia looks for it every day.",
    },
    ...(domain.cname_target === null
      ? []
      : [
          {
            type: "CNAME" as const,
            name: domain.domain,
            value: domain.cname_target,
            why: "Sends the domain's requests to this server, which gets its certificate.",
          },
        ]),
  ];
}
