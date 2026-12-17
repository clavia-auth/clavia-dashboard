import { describe, expect, it } from "vitest";

import { groupSections, sectionOf, SECTIONS, visibleSections } from "@/components/shell/navigation";
import type { ManagementScope } from "@/core/management/schemas";

describe("the navigation", () => {
  it("puts every section in a group, in the order it shows them", () => {
    const groups = groupSections(SECTIONS);

    expect(groups.map((group) => group.label)).toEqual([
      null,
      "People",
      "Apps & APIs",
      "Sign-in pages",
      "Security",
      "Developers",
      "Instance",
    ]);
    expect(groups.flatMap((group) => group.sections)).toHaveLength(SECTIONS.length);
    expect(groups.map((group) => group.sections.map((section) => section.title))).toEqual([
      ["Overview"],
      ["Users", "Organizations", "Roles", "Sign-in methods"],
      ["Applications", "APIs", "Self-registration"],
      ["Branding", "Custom domains"],
      ["Keys", "Audit log", "Webhooks"],
      ["Endpoints", "Token inspector", "Try a sign-in", "Your session"],
      ["Tenants"],
    ]);
  });

  it("shows an operator holding no scope only what needs none", () => {
    const visible = visibleSections(() => false);

    expect(visible.map((section) => section.title)).toEqual([
      "Overview",
      "Endpoints",
      "Token inspector",
      "Your session",
    ]);
    expect(groupSections(visible).map((group) => group.label)).toEqual([null, "Developers"]);
  });

  it("shows a section to the operator whose token reaches it, and no other", () => {
    const held = new Set<ManagementScope>(["read:users", "read:clients"]);
    const visible = visibleSections((scope) => held.has(scope)).map((section) => section.title);

    expect(visible).toEqual([
      "Overview",
      "Users",
      "Applications",
      "Endpoints",
      "Token inspector",
      "Try a sign-in",
      "Your session",
    ]);
  });

  it("finds the section a page belongs to", () => {
    expect(sectionOf("/")?.title).toBe("Overview");
    expect(sectionOf("/users/3f2a/roles")?.title).toBe("Users");
    expect(sectionOf("/connections")?.title).toBe("Sign-in methods");
    expect(sectionOf("/tools/token-inspector")?.title).toBe("Token inspector");
  });

  it("does not take a section for another that starts with its address", () => {
    expect(sectionOf("/users-archive")).toBeNull();
    expect(sectionOf("/nowhere")).toBeNull();
  });
});
