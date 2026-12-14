import type { CurrentSession } from "@clavia-auth/core";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ManagementError } from "@/core/management/errors";
import type { UsersApi } from "@/core/management/management-api";
import { Operator } from "@/core/operator";

// The action runs as it does in Next, with the operator and the Management API replaced by doubles, and Next's
// navigation recorded instead of thrown.
const navigation = vi.hoisted(() => ({ redirected: [] as string[], refreshed: 0 }));
const context = vi.hoisted(() => ({ scopes: [] as string[], users: {} as Partial<UsersApi> }));

vi.mock("next/navigation", () => ({
  redirect: (path: string) => {
    navigation.redirected.push(path);
  },
  unstable_rethrow: () => {},
}));
vi.mock("next/cache", () => ({
  refresh: () => {
    navigation.refreshed++;
  },
}));
vi.mock("@/server/operator", () => ({
  signedIn: async () => ({
    operator: Operator.of({
      person: { sub: "operator-1", name: null, email: null, email_verified: null, picture: null },
      scopes: context.scopes,
      data: null,
    } satisfies CurrentSession),
    api: { users: context.users },
    signedInAt: 0,
    amr: [],
  }),
  stepUp: async () => {},
}));

const { createUser } = await import("@/app/(console)/users/actions");

const IDLE = { status: "idle" } as const;
const USER_ID = "3f8e2d1c-5b4a-4c9e-8d7f-6a5b4c3d2e1f";

function form(values: Record<string, string>): FormData {
  const data = new FormData();
  for (const [name, value] of Object.entries(values)) data.set(name, value);

  return data;
}

function api(overrides: Partial<UsersApi> = {}) {
  const create = vi.fn<UsersApi["create"]>(async () => ({ id: USER_ID }) as Awaited<ReturnType<UsersApi["create"]>>);
  const sendPasswordLink = vi.fn<UsersApi["sendPasswordLink"]>(async () => ({ kind: "invitation" }));
  context.users = { create, sendPasswordLink, ...overrides };

  return { create, sendPasswordLink };
}

beforeEach(() => {
  navigation.redirected = [];
  navigation.refreshed = 0;
  context.scopes = ["create:users", "create:user_tickets"];
});

describe("creating a user with an invitation", () => {
  it("makes the account without a password, mails the link, then opens the account", async () => {
    const { create, sendPasswordLink } = api();

    await createUser(
      IDLE,
      form({ email: "grace@example.com", name: "Grace Hopper", connection: "staff", password_choice: "invite" }),
    );

    expect(create).toHaveBeenCalledWith({
      email: "grace@example.com",
      name: "Grace Hopper",
      connection: "staff",
      email_verified: false,
      is_active: true,
    });
    expect(sendPasswordLink).toHaveBeenCalledWith(USER_ID);
    expect(navigation.redirected).toEqual([`/users/${USER_ID}`]);
  });

  it("ignores a password sent along with it", async () => {
    const { create } = api();

    await createUser(IDLE, form({ email: "grace@example.com", password_choice: "invite", password: "correct horse" }));

    expect(create.mock.calls[0]?.[0]).not.toHaveProperty("password");
  });

  it("makes nothing when the operator cannot send the link", async () => {
    context.scopes = ["create:users"];
    const { create, sendPasswordLink } = api();

    const state = await createUser(IDLE, form({ email: "grace@example.com", password_choice: "invite" }));

    expect(create).not.toHaveBeenCalled();
    expect(sendPasswordLink).not.toHaveBeenCalled();
    expect(state).toMatchObject({ status: "error", message: expect.stringContaining("create:user_tickets") });
    expect(navigation.redirected).toEqual([]);
  });

  it.each([
    ["service_unavailable", "no mail can be sent"],
    ["rate_limited", "too many links"],
  ] as const)("keeps the account and says so when the link is refused (%s)", async (kind, reason) => {
    api({
      sendPasswordLink: async () => {
        throw new ManagementError(kind, "Refused.");
      },
    });

    const state = await createUser(IDLE, form({ email: "grace@example.com", password_choice: "invite" }));

    expect(state).toMatchObject({ status: "uninvited", userId: USER_ID });
    expect(state.status === "uninvited" ? state.message : "").toContain("The account was made, but no invitation");
    expect(state.status === "uninvited" ? state.message : "").toContain(reason);
    expect(navigation.redirected).toEqual([]);
    expect(navigation.refreshed).toBe(1);
  });
});

describe("creating a user with a password", () => {
  it("sets the password and sends nothing", async () => {
    const { create, sendPasswordLink } = api();

    await createUser(
      IDLE,
      form({ email: "ada@example.com", password_choice: "set", password: "correct horse", email_verified: "on" }),
    );

    expect(create).toHaveBeenCalledWith({
      email: "ada@example.com",
      password: "correct horse",
      email_verified: true,
      is_active: true,
    });
    expect(sendPasswordLink).not.toHaveBeenCalled();
    expect(navigation.redirected).toEqual([`/users/${USER_ID}`]);
  });

  it("needs no scope to send links", async () => {
    context.scopes = ["create:users"];
    const { create } = api();

    await createUser(IDLE, form({ email: "ada@example.com", password_choice: "set", password: "correct horse" }));

    expect(create).toHaveBeenCalled();
  });

  it("takes a password of 256 characters, and refuses one of 257 under its field", async () => {
    const { create } = api();

    await createUser(IDLE, form({ email: "ada@example.com", password_choice: "set", password: "a".repeat(256) }));
    expect(create).toHaveBeenCalledWith(expect.objectContaining({ password: "a".repeat(256) }));

    create.mockClear();
    const state = await createUser(
      IDLE,
      form({ email: "ada@example.com", password_choice: "set", password: "a".repeat(257) }),
    );
    expect(state).toMatchObject({ status: "error", fields: { password: "At most 256 characters." } });
    expect(create).not.toHaveBeenCalled();
  });

  it("refuses a password too short, under its field, before Clavia is asked", async () => {
    const { create } = api();

    const state = await createUser(IDLE, form({ email: "ada@example.com", password_choice: "set", password: "short" }));

    expect(state).toMatchObject({ status: "error", fields: { password: "At least 8 characters." } });
    expect(create).not.toHaveBeenCalled();
  });

  it("shows Clavia's refusal where it points", async () => {
    api({
      create: async () => {
        throw new ManagementError("invalid", "Refused.", [
          { pointer: "/password", parameter: null, detail: "This password appears in a data breach." },
        ]);
      },
    });

    const state = await createUser(
      IDLE,
      form({ email: "ada@example.com", password_choice: "set", password: "password123" }),
    );

    expect(state).toMatchObject({ status: "error", fields: { password: "This password appears in a data breach." } });
    expect(navigation.redirected).toEqual([]);
  });
});
