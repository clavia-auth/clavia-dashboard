import { isValidElement, Suspense, type ReactElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { TooltipProvider } from "@/components/ui/tooltip";
import { ManagementError } from "@/core/management/errors";
import type { ConnectionStrategy, ManagementScope, User } from "@/core/management/schemas";

const signedIn = vi.hoisted(() => ({ scopes: [] as ManagementScope[], sessions: async (): Promise<unknown[]> => [] }));
const user = vi.hoisted(() => ({ current: {} as User, strategy: null as ConnectionStrategy | null }));

vi.mock("@/server/operator", () => ({
  signedIn: async () => ({
    operator: { can: (scope: ManagementScope) => signedIn.scopes.includes(scope) },
    api: { users: { sessions: () => signedIn.sessions() } },
  }),
}));
vi.mock("@/server/load", () => ({ load: <T,>(read: Promise<T>) => read }));
vi.mock("@/app/(console)/users/[userId]/data", () => ({
  userById: async () => user.current,
  accountConnection: async () => (user.strategy === null ? null : { strategy: user.strategy, display_name: "Acme" }),
}));
vi.mock("@/app/(console)/users/[userId]/profile-form", () => ({
  ProfileForm: () => <section>PROFILE</section>,
}));
vi.mock("@/app/(console)/users/[userId]/password-card", () => ({
  PasswordCard: () => <section>PASSWORD</section>,
}));
vi.mock("@/app/(console)/users/[userId]/sign-in-card", () => ({
  SignInCard: () => <section>SIGN-IN</section>,
}));
vi.mock("@/app/(console)/users/[userId]/metadata-form", () => ({
  MetadataForm: () => <section>METADATA</section>,
}));

const { default: Page } = await import("@/app/(console)/users/[userId]/page");
const { MetadataForm } = await import("@/app/(console)/users/[userId]/metadata-form");
const { PasswordCard } = await import("@/app/(console)/users/[userId]/password-card");
const { SignInCard } = await import("@/app/(console)/users/[userId]/sign-in-card");

const GRACE = {
  id: "8d0f5a52-4a1c-4c4e-9d55-0d1b6a8f0c11",
  connection: "acme-workforce",
  has_password: true,
  password_changed_at: null,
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
    signedIn.sessions = async () => [];
    user.current = GRACE;
    user.strategy = "database";
  });

  it("puts the profile in one column, the password above the metadata in the other", async () => {
    expect(await render()).toBe(
      '<div class="cl-columns"><section>PROFILE</section>' +
        '<div class="cl-stack"><section>PASSWORD</section><section>METADATA</section></div></div>',
    );
  });

  it("shows the Password card to an operator who cannot change it, its actions left to the card", async () => {
    signedIn.scopes = [];

    expect(await render()).toBe(
      '<div class="cl-columns"><section>PROFILE</section>' +
        '<div class="cl-stack"><section>PASSWORD</section><section>METADATA</section></div></div>',
    );
    const card = find(await Page({ params: Promise.resolve({ userId: GRACE.id }) }), PasswordCard);
    expect(card?.props).toMatchObject({ canSetPassword: false, canSendLink: false });
  });

  it("hands the card what the operator may do", async () => {
    signedIn.scopes = ["update:users", "create:user_tickets"];

    const card = find(await Page({ params: Promise.resolve({ userId: GRACE.id }) }), PasswordCard);
    expect(card?.props).toMatchObject({ canSetPassword: true, canSendLink: true });
  });

  const WITHOUT_CARD =
    '<div class="cl-columns"><section>PROFILE</section>' +
    '<div class="cl-stack"><section>SIGN-IN</section><section>METADATA</section></div></div>';
  const WITH_CARD =
    '<div class="cl-columns"><section>PROFILE</section>' +
    '<div class="cl-stack"><section>PASSWORD</section><section>METADATA</section></div></div>';

  it("has a Sign-in card, no Password card, for an account that signs in with an emailed code", async () => {
    user.current = { ...GRACE, connection: "email" } as unknown as User;
    user.strategy = "passwordless";

    expect(await render()).toBe(WITHOUT_CARD);

    // Its name says what it is, even to an operator who cannot read connections.
    user.strategy = null;
    expect(await render()).toBe(WITHOUT_CARD);
  });

  it("has a Sign-in card, no Password card, for an account another provider signs in", async () => {
    for (const strategy of ["social", "oidc", "saml"] as const) {
      user.current = { ...GRACE, connection: `acme-${strategy}` } as unknown as User;
      user.strategy = strategy;

      expect(await render()).toBe(WITHOUT_CARD);
    }
  });

  it("hands the Sign-in card the connection and the same streamed last sign-in", async () => {
    user.current = { ...GRACE, connection: "google" } as unknown as User;
    user.strategy = "social";

    const card = find(await Page({ params: Promise.resolve({ userId: GRACE.id }) }), SignInCard);

    expect(card?.props.connection).toEqual({ strategy: "social", display_name: "Acme" });
    const streamed = find(card?.props.lastSignIn as ReactNode, Suspense);
    expect((streamed?.props.children as ReactElement<{ userId: string }>).props.userId).toBe(GRACE.id);
  });

  it("keeps the Password card when the connection's kind is unknown, and Clavia's refusal answers", async () => {
    user.current = { ...GRACE, connection: "google" } as unknown as User;
    user.strategy = null;

    expect(await render()).toBe(WITH_CARD);
  });

  it("streams the last sign-in from the newest open session, and leaves it out when there is none", async () => {
    const card = find(await Page({ params: Promise.resolve({ userId: GRACE.id }) }), PasswordCard);
    const streamed = find(card?.props.lastSignIn as ReactNode, Suspense);
    const last = streamed?.props.children as ReactElement<{ userId: string }>;
    const read = () => (last.type as (props: { userId: string }) => Promise<ReactNode>)(last.props);

    signedIn.sessions = async () => [
      { sid: "a", created_at: "2026-12-14T09:12:00Z", expires_at: "", amr: ["hwk", "user"], connection: "x" },
    ];
    const markup = renderToStaticMarkup(<TooltipProvider>{await read()}</TooltipProvider>);
    expect(markup).toMatch(
      /^<dt>Last sign-in<\/dt><dd><time dateTime="2026-12-14T09:12:00Z"[^>]*>[^<]+<\/time>, with a passkey<\/dd>$/,
    );

    signedIn.sessions = async () => [];
    expect(await read()).toBeNull();

    signedIn.sessions = async () => {
      throw new ManagementError("unavailable", "Clavia did not answer.");
    };
    expect(await read()).toBeNull();
  });

  it("hands the metadata form its version rather than keying it, so a save's outcome outlives the refresh", async () => {
    user.current = { ...GRACE, app_metadata: { plan: "gold" } } as unknown as User;

    const form = find(await Page({ params: Promise.resolve({ userId: GRACE.id }) }), MetadataForm);

    expect(form).not.toBeNull();
    expect(form?.key).toBeNull();
    expect(form?.props.version).toBe('{"plan":"gold"}');
  });
});
