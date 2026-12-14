import { isValidElement, type ReactElement, type ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ManagementError } from "@/core/management/errors";
import type { Connection, ManagementScope, User } from "@/core/management/schemas";

const context = vi.hoisted(() => ({
  scopes: [] as ManagementScope[],
  user: {} as User,
  connection: async (name: string): Promise<Connection> => ({ name, strategy: "database" }) as Connection,
  asked: [] as string[],
}));

vi.mock("@/server/operator", () => ({
  signedIn: async () => ({
    operator: { can: (scope: ManagementScope) => context.scopes.includes(scope), identity: { subject: "ada" } },
    api: {
      users: { get: async () => context.user },
      connections: {
        get: (name: string) => {
          context.asked.push(name);
          return context.connection(name);
        },
      },
    },
  }),
}));
vi.mock("@/server/load", () => ({ find: <T,>(read: Promise<T>) => read, load: <T,>(read: Promise<T>) => read }));
vi.mock("@/app/(console)/users/[userId]/user-actions", () => ({ UserActions: () => null }));

const { default: Layout } = await import("@/app/(console)/users/[userId]/layout");
const { UserActions } = await import("@/app/(console)/users/[userId]/user-actions");

const GRACE = {
  id: "8d0f5a52-4a1c-4c4e-9d55-0d1b6a8f0c11",
  connection: "password",
  email: "grace@acme.example",
  email_verified: true,
  is_active: true,
  has_password: true,
  password_changed_at: null,
  mfa_enrolled: false,
  passkey_count: 0,
  name: "Grace Hopper",
  created_at: "2026-03-14T09:00:00Z",
} as unknown as User;

/** The first element of this type in the tree the layout returns, as the layout wrote it. */
function find(node: ReactNode, type: unknown): ReactElement<Record<string, unknown>> | null {
  if (Array.isArray(node)) {
    for (const child of node as ReactNode[]) {
      const found = find(child, type);
      if (found !== null) return found;
    }
    return null;
  }
  if (!isValidElement<{ children?: ReactNode }>(node)) return null;
  if (node.type === type) return node as ReactElement<Record<string, unknown>>;

  return find(node.props.children, type);
}

async function moreMenu(): Promise<Record<string, unknown> | undefined> {
  const tree = await Layout({ params: Promise.resolve({ userId: GRACE.id }), children: null });

  return find(tree, UserActions)?.props;
}

describe("a user's More menu", () => {
  beforeEach(() => {
    context.scopes = ["read:users", "create:user_tickets", "read:connections"];
    context.user = GRACE;
    context.connection = async (name) => ({ name, strategy: "database" }) as Connection;
    context.asked = [];
  });

  it("offers the password link to an account in a pool", async () => {
    expect(await moreMenu()).toMatchObject({ canSendPasswordLink: true });
    expect(context.asked).toEqual(["password"]);
  });

  it("offers no password link to an account another provider signs in, which Clavia would refuse", async () => {
    context.user = { ...GRACE, connection: "google" };
    context.connection = async (name) => ({ name, strategy: "social" }) as Connection;

    expect(await moreMenu()).toMatchObject({ canSendPasswordLink: false });
  });

  it("offers it when the connections cannot be read, and lets Clavia's refusal answer", async () => {
    context.user = { ...GRACE, connection: "google" };
    context.scopes = ["read:users", "create:user_tickets"];

    expect(await moreMenu()).toMatchObject({ canSendPasswordLink: true });
    expect(context.asked).toEqual([]);

    context.scopes.push("read:connections");
    context.connection = async () => {
      throw new ManagementError("unavailable", "Clavia did not answer.");
    };
    expect(await moreMenu()).toMatchObject({ canSendPasswordLink: true });
  });

  it("never offers it to the email connection's accounts, whatever can be read", async () => {
    context.user = { ...GRACE, connection: "email" };
    context.scopes = ["read:users", "create:user_tickets"];

    expect(await moreMenu()).toMatchObject({ canSendPasswordLink: false });
  });

  it("offers no link without create:user_tickets, whatever the account", async () => {
    context.scopes = ["read:users", "read:connections"];

    expect(await moreMenu()).toMatchObject({ canSendPasswordLink: false });
  });
});
