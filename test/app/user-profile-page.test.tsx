import { isValidElement, type ReactElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { ManagementScope, User } from "@/core/management/schemas";

const signedIn = vi.hoisted(() => ({ scopes: [] as ManagementScope[] }));
const user = vi.hoisted(() => ({ current: {} as User }));

vi.mock("@/server/operator", () => ({
  signedIn: async () => ({
    operator: { can: (scope: ManagementScope) => signedIn.scopes.includes(scope) },
  }),
}));
vi.mock("@/app/(console)/users/[userId]/data", () => ({ userById: async () => user.current }));
vi.mock("@/app/(console)/users/[userId]/profile-form", () => ({
  ProfileForm: () => <section>PROFILE</section>,
  PasswordForm: () => <section>PASSWORD</section>,
}));
vi.mock("@/app/(console)/users/[userId]/metadata-form", () => ({
  MetadataForm: () => <section>METADATA</section>,
}));

const { default: Page } = await import("@/app/(console)/users/[userId]/page");
const { MetadataForm } = await import("@/app/(console)/users/[userId]/metadata-form");

const GRACE = {
  id: "8d0f5a52-4a1c-4c4e-9d55-0d1b6a8f0c11",
  connection: "acme-workforce",
  has_password: true,
  app_metadata: {},
} as unknown as User;

async function render(): Promise<string> {
  return renderToStaticMarkup(await Page({ params: Promise.resolve({ userId: GRACE.id }) }));
}

/** The first element of this type in the tree the page returns, as the page wrote it. */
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

describe("a user's Profile tab", () => {
  beforeEach(() => {
    signedIn.scopes = ["update:users", "update:users_app_metadata"];
    user.current = GRACE;
  });

  it("puts the profile in one column, the password above the metadata in the other", async () => {
    expect(await render()).toBe(
      '<div class="cl-columns"><section>PROFILE</section>' +
        '<div class="cl-stack"><section>PASSWORD</section><section>METADATA</section></div></div>',
    );
  });

  it("keeps the two columns when the password cannot be set here", async () => {
    signedIn.scopes = [];

    expect(await render()).toBe(
      '<div class="cl-columns"><section>PROFILE</section>' +
        '<div class="cl-stack"><section>METADATA</section></div></div>',
    );
  });

  it("hands the metadata form its version rather than keying it, so a save's outcome outlives the refresh", async () => {
    user.current = { ...GRACE, app_metadata: { plan: "gold" } } as unknown as User;

    const form = find(await Page({ params: Promise.resolve({ userId: GRACE.id }) }), MetadataForm);

    expect(form).not.toBeNull();
    expect(form?.key).toBeNull();
    expect(form?.props.version).toBe('{"plan":"gold"}');
  });
});
