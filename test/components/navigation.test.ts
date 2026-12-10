import { describe, expect, it } from "vitest";

import { groupSections, SECTIONS } from "@/components/shell/navigation";

describe("groupSections", () => {
  it("puts every section in a group, in the sidebar's order", () => {
    const groups = groupSections(SECTIONS);

    expect(groups.map((group) => group.label)).toEqual([
      null,
      "Identity",
      "Applications",
      "Activity",
      "Configuration",
      "Tools",
    ]);
    expect(groups.flatMap((group) => group.sections)).toHaveLength(SECTIONS.length);
    expect(groups[1]?.sections.map((section) => section.title)).toEqual(["Users", "Roles", "Connections"]);
  });

  it("drops a group the operator can see nothing in", () => {
    const visible = SECTIONS.filter((section) => section.needs === null);

    expect(groupSections(visible).map((group) => group.label)).toEqual([null, "Configuration", "Tools"]);
  });
});
