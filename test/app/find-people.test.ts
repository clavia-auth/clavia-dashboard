import { beforeEach, describe, expect, it, vi } from "vitest";

import { ManagementError } from "@/core/management/errors";
import type { ManagementScope } from "@/core/management/schemas";

const context = vi.hoisted(() => ({ scopes: [] as ManagementScope[], list: vi.fn() }));

vi.mock("@/server/operator", () => ({
  signedIn: async () => ({
    operator: { can: (scope: ManagementScope) => context.scopes.includes(scope) },
    api: { users: { list: context.list } },
  }),
}));

const { findUsers } = await import("@/app/(console)/find-people");

beforeEach(() => {
  context.scopes = ["read:users"];
  context.list.mockReset();
});

describe("finding people to pick", () => {
  it("asks for ten whose address contains the search, and gives their id, address and name", async () => {
    context.list.mockResolvedValue({
      items: [{ id: "u1", email: "ada@acme.example", name: "Ada", picture: null }],
      total: 1,
      page: 1,
      per_page: 10,
    });

    expect(await findUsers("  ada ")).toEqual([{ id: "u1", email: "ada@acme.example", name: "Ada" }]);
    expect(context.list).toHaveBeenCalledWith({ search: "ada", perPage: 10 });
  });

  it("finds nobody for an empty search, without read:users, or when Clavia refuses", async () => {
    expect(await findUsers("  ")).toEqual([]);

    context.scopes = [];
    expect(await findUsers("ada")).toEqual([]);

    context.scopes = ["read:users"];
    context.list.mockRejectedValue(new ManagementError("unavailable", "Clavia did not answer."));
    expect(await findUsers("ada")).toEqual([]);
    expect(context.list).toHaveBeenCalledTimes(1);
  });
});
