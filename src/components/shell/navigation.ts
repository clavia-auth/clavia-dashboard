import type { Route } from "next";

import type { ManagementScope } from "@/core/management/schemas";

/** The groups the navigation sorts sections into, in the order the sidebar shows them; null heads no group. */
export const GROUPS = [null, "Identity", "Applications", "Activity", "Configuration", "Tools"] as const;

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
    | "endpoints"
    | "session"
    | "authorize"
    | "jwt";
  /** What the operator's token must carry to see it; null for every operator. */
  needs: ManagementScope | null;
  description: string;
  group: Group;
}>;

export const SECTIONS: readonly Section[] = [
  {
    title: "Overview",
    href: "/",
    icon: "overview",
    needs: null,
    description: "Your deployment at a glance",
    group: null,
  },
  {
    title: "Users",
    href: "/users",
    icon: "users",
    needs: "read:users",
    description: "People who sign in",
    group: "Identity",
  },
  {
    title: "Applications",
    href: "/applications",
    icon: "applications",
    needs: "read:clients",
    description: "Clients that ask for tokens",
    group: "Applications",
  },
  {
    title: "APIs",
    href: "/apis",
    icon: "apis",
    needs: "read:resource_servers",
    description: "What tokens are for",
    group: "Applications",
  },
  {
    title: "Roles",
    href: "/roles",
    icon: "roles",
    needs: "read:roles",
    description: "Who may do what",
    group: "Identity",
  },
  {
    title: "Connections",
    href: "/connections",
    icon: "connections",
    needs: "read:connections",
    description: "Ways to sign in",
    group: "Identity",
  },
  {
    title: "Initial access tokens",
    href: "/initial-access-tokens",
    icon: "tokens",
    needs: "read:initial_access_tokens",
    description: "Let software register itself",
    group: "Applications",
  },
  {
    title: "Signing keys",
    href: "/signing-keys",
    icon: "keys",
    needs: "read:signing_keys",
    description: "What tokens are signed with",
    group: "Configuration",
  },
  {
    title: "Audit log",
    href: "/audit",
    icon: "audit",
    needs: "read:audit_events",
    description: "What happened",
    group: "Activity",
  },
  {
    title: "Webhooks",
    href: "/webhooks",
    icon: "webhooks",
    needs: "read:webhooks",
    description: "Send audit events elsewhere",
    group: "Activity",
  },
  {
    title: "Endpoints",
    href: "/endpoints",
    icon: "endpoints",
    needs: null,
    description: "Addresses and standards to integrate with",
    group: "Configuration",
  },
  {
    title: "Session",
    href: "/tools/session",
    icon: "session",
    needs: null,
    description: "The token your session acts with",
    group: "Tools",
  },
  {
    title: "JWT",
    href: "/tools/jwt",
    icon: "jwt",
    needs: null,
    description: "Decode a JSON Web Token",
    group: "Tools",
  },
  {
    title: "Authorization request",
    href: "/tools/authorization-request",
    icon: "authorize",
    needs: "read:clients",
    description: "Sign in as an application would",
    group: "Tools",
  },
];

export type SectionGroup = Readonly<{ label: Group; sections: readonly Section[] }>;

/** The sections in their groups, in the order of GROUPS then of SECTIONS; a group left empty is dropped. */
export function groupSections(sections: readonly Section[]): readonly SectionGroup[] {
  return GROUPS.map((label) => ({ label, sections: sections.filter((section) => section.group === label) })).filter(
    (group) => group.sections.length > 0,
  );
}
