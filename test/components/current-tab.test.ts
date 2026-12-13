import { describe, expect, it } from "vitest";

import { currentTab } from "@/components/app/current-tab";

const tabs = ["/users/3f2a", "/users/3f2a/roles", "/users/3f2a/sessions"];

describe("the open tab", () => {
  it("is the thing's own tab on its address", () => {
    expect(currentTab("/users/3f2a", tabs)).toBe("/users/3f2a");
  });

  it("is the longest address the path is, or lies under", () => {
    expect(currentTab("/users/3f2a/roles", tabs)).toBe("/users/3f2a/roles");
    expect(currentTab("/users/3f2a/sessions/9c1e", tabs)).toBe("/users/3f2a/sessions");
  });

  it("is none for another thing whose address starts the same", () => {
    expect(currentTab("/users/3f2a9", tabs)).toBeNull();
  });
});
