import type { Route } from "next";

import type { ManagementScope } from "@/core/management/schemas";

/** The groups the navigation sorts sections into, in the order it shows them; null heads no group. */
export const GROUPS = [null, "People", "Apps & APIs", "Sign-in pages", "Security", "Developers", "Instance"] as const;

export type Group = (typeof GROUPS)[number];

/** The sections of the dashboard, each shown only to an operator whose token can read it. */
export type Section = Readonly<{
  title: string;
  href: Route;
  icon:
    | "overview"
    | "users"
    | "applications"
    | "apis"
    | "roles"
    | "connections"
    | "keys"
    | "tokens"
    | "audit"
    | "webhooks"
    | "tenants"
    | "domains"
    | "branding"
    | "organizations"
    | "endpoints"
    | "session"
    | "authorize"
    | "jwt";
  /** What the operator's token must carry to see it; null for every operator. */
  needs: ManagementScope | null;
  description: string;
  group: Group;
}>;

/** In the order the navigation shows them, group by group. A section's title is its page's heading. */
export const SECTIONS: readonly Section[] = [
  {
    title: "Overview",
    href: "/",
    icon: "overview",
    needs: null,
    description: "Security posture, sign-ins and what changed",
    group: null,
  },
  {
    title: "Users",
    href: "/users",
    icon: "users",
    needs: "read:users",
    description: "People who sign in",
    group: "People",
  },
  {
    title: "Organizations",
    href: "/organizations",
    icon: "organizations",
    needs: "read:organizations",
    description: "The companies your applications serve, and their members",
    group: "People",
  },
  {
    title: "Roles",
    href: "/roles",
    icon: "roles",
    needs: "read:roles",
    description: "Who may do what",
    group: "People",
  },
  {
    title: "Sign-in methods",
    href: "/connections",
    icon: "connections",
    needs: "read:connections",
    description: "Passwords, social and enterprise sign-in (connections)",
    group: "People",
  },
  {
    title: "Applications",
    href: "/applications",
    icon: "applications",
    needs: "read:clients",
    description: "What asks Clavia for tokens (clients)",
    group: "Apps & APIs",
  },
  {
    title: "APIs",
    href: "/apis",
    icon: "apis",
    needs: "read:resource_servers",
    description: "What tokens are for (resource servers)",
    group: "Apps & APIs",
  },
  {
    title: "Self-registration",
    href: "/self-registration",
    icon: "tokens",
    needs: "read:initial_access_tokens",
    description: "Let software register itself (initial access tokens)",
    group: "Apps & APIs",
  },
  {
    title: "Branding",
    href: "/branding",
    icon: "branding",
    needs: "read:branding",
    description: "How your sign-in pages look",
    group: "Sign-in pages",
  },
  {
    title: "Custom domains",
    href: "/custom-domains",
    icon: "domains",
    needs: "read:custom_domains",
    description: "Serve the sign-in pages on domains of your own",
    group: "Sign-in pages",
  },
  {
    title: "Keys",
    href: "/keys",
    icon: "keys",
    needs: "read:signing_keys",
    description: "Signing, encryption and SAML keys",
    group: "Security",
  },
  {
    title: "Audit log",
    href: "/audit",
    icon: "audit",
    needs: "read:audit_events",
    description: "Everything that happened, and who did it",
    group: "Security",
  },
  {
    title: "Webhooks",
    href: "/webhooks",
    icon: "webhooks",
    needs: "read:webhooks",
    description: "Send audit events elsewhere",
    group: "Security",
  },
  {
    title: "Endpoints",
    href: "/endpoints",
    icon: "endpoints",
    needs: null,
    description: "Addresses and standards to integrate with",
    group: "Developers",
  },
  {
    title: "Token inspector",
    href: "/tools/token-inspector",
    icon: "jwt",
    needs: null,
    description: "Read or build a JSON Web Token",
    group: "Developers",
  },
  {
    title: "Try a sign-in",
    href: "/tools/try-sign-in",
    icon: "authorize",
    needs: "read:clients",
    description: "Sign in as an application would (authorization request)",
    group: "Developers",
  },
  {
    title: "Your session",
    href: "/tools/session",
    icon: "session",
    needs: null,
    description: "The token your session acts with",
    group: "Developers",
  },
  {
    title: "Tenants",
    href: "/tenants",
    icon: "tenants",
    needs: "read:tenants",
    description: "Identity providers of this instance, each with its own accounts and keys",
    group: "Instance",
  },
];

/** The sections an operator may open: those that need nothing, and those their token's scopes reach. */
export function visibleSections(can: (scope: ManagementScope) => boolean): readonly Section[] {
  return SECTIONS.filter((section) => section.needs === null || can(section.needs));
}

/** The section a path belongs to: the one whose address starts it, the overview only for itself. */
export function sectionOf(pathname: string, sections: readonly Section[] = SECTIONS): Section | null {
  return (
    sections.find((section) =>
      section.href === "/" ? pathname === "/" : pathname === section.href || pathname.startsWith(`${section.href}/`),
    ) ?? null
  );
}

export type SectionGroup = Readonly<{ label: Group; sections: readonly Section[] }>;

/** The sections in their groups, in the order of GROUPS then of SECTIONS; a group left empty is dropped. */
export function groupSections(sections: readonly Section[]): readonly SectionGroup[] {
  return GROUPS.map((label) => ({ label, sections: sections.filter((section) => section.group === label) })).filter(
    (group) => group.sections.length > 0,
  );
}
