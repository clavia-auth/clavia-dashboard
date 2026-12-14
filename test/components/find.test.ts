import { beforeEach, describe, expect, it, vi } from "vitest";

import type { ManagementScope } from "@/core/management/schemas";

const held = new Set<ManagementScope>();
const api = {
  users: { list: vi.fn() },
  clients: { list: vi.fn() },
  resourceServers: { list: vi.fn() },
  roles: { list: vi.fn() },
};
vi.mock("@/server/operator", () => ({
  signedIn: async () => ({
    operator: { can: (scope: ManagementScope) => held.has(scope), identity: { subject: "ada" } },
    api,
  }),
}));

const { findAnything } = await import("@/app/(console)/find");

const user = (email: string) => ({
  id: email,
  name: null,
  email,
  is_active: true,
  has_password: true,
  mfa_enrolled: false,
  connection: "acme-workforce",
});

describe("finding anything", () => {
  beforeEach(() => {
    held.clear();
    api.users.list.mockResolvedValue({ items: [user("grace.h@acme.example"), user("grace@acme.example")] });
    api.clients.list.mockResolvedValue({
      items: [{ client_id: "grace-app", name: "Grace app", client_type: "public" }],
    });
    api.resourceServers.list.mockResolvedValue({ items: [] });
    api.roles.list.mockResolvedValue({ items: [] });
  });

  it("searches only what the operator's token can read", async () => {
    held.add("read:users");

    const groups = await findAnything("grace@acme.example");

    expect(groups.map((group) => group.label)).toEqual(["People"]);
    expect(api.clients.list).not.toHaveBeenCalled();
    expect(api.users.list).toHaveBeenCalledWith({ search: "grace@acme.example", perPage: 5 });
  });

  it("shows whoever has the address typed first", async () => {
    held.add("read:users");

    const [people] = await findAnything("grace@acme.example");

    expect(people?.items.map((item) => item.title)).toEqual(["grace@acme.example", "grace.h@acme.example"]);
  });

  it("says a group could not be searched, and keeps the others", async () => {
    held.add("read:users").add("read:clients");
    api.users.list.mockRejectedValue(new Error("Clavia did not answer"));

    const groups = await findAnything("grace");

    expect(groups).toEqual([
      { label: "People", items: [], failed: true },
      { label: "Applications", items: [expect.objectContaining({ title: "Grace app" })] },
    ]);
  });

  it("asks nothing for under two characters, or for something that is not text", async () => {
    held.add("read:users");

    expect(await findAnything("g")).toEqual([]);
    expect(await findAnything({ search: "grace" })).toEqual([]);
    expect(api.users.list).not.toHaveBeenCalled();
  });

  it("leaves out a group with nothing found", async () => {
    held.add("read:users").add("read:roles");

    expect((await findAnything("grace")).map((group) => group.label)).toEqual(["People"]);
  });
});
