import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { SignInCard } from "@/app/(console)/users/[userId]/sign-in-card";
import { signInElsewhere } from "@/app/(console)/users/[userId]/words";
import type { User } from "@/core/management/schemas";

const GRACE: User = {
  id: "8d0f5a52-4a1c-4c4e-9d55-0d1b6a8f0c11",
  connection: "google",
  email: "grace@acme.example",
  email_verified: true,
  is_active: true,
  has_password: false,
  password_changed_at: null,
  mfa_enrolled: false,
  passkey_count: 0,
  name: "Grace Hopper",
  given_name: "Grace",
  family_name: "Hopper",
  nickname: null,
  picture: null,
  locale: null,
  created_at: "2026-03-14T09:00:00Z",
  updated_at: "2026-03-14T09:00:00Z",
  app_metadata: {},
};

const GOOGLE = { strategy: "social", display_name: "Google" } as const;
const EMAIL = { strategy: "passwordless", display_name: "Email" } as const;

const html = (card: React.ReactElement) => renderToStaticMarkup(card).replaceAll("&#x27;", "'");

describe("how the Sign-in card says a person outside a pool signs in", () => {
  it("names the connection another provider signs them in through", () => {
    expect(signInElsewhere(GRACE, GOOGLE)).toBe("Grace signs in through Google.");
    expect(signInElsewhere(GRACE, { strategy: "saml", display_name: "Acme SSO" })).toBe(
      "Grace signs in through Acme SSO.",
    );
  });

  it("says an emailed code or link for the passwordless connection, read or not", () => {
    const email = { ...GRACE, connection: "email" };

    expect(signInElsewhere(email, EMAIL)).toBe("Grace signs in with a code or link emailed to them.");
    expect(signInElsewhere(email, null)).toBe("Grace signs in with a code or link emailed to them.");
  });

  it("says they hold a passkey, without claiming how they use it", () => {
    expect(signInElsewhere({ ...GRACE, passkey_count: 2, mfa_enrolled: true }, GOOGLE)).toBe(
      "Grace signs in through Google, and has a passkey.",
    );
  });

  it("names the authenticator app when there is a second factor and no passkey", () => {
    expect(signInElsewhere({ ...GRACE, mfa_enrolled: true }, GOOGLE)).toBe(
      "Grace signs in through Google and an authenticator app.",
    );
  });
});

describe("the Sign-in card", () => {
  it("states the connection and its kind, then the streamed last sign-in", () => {
    const card = html(
      <SignInCard
        user={GRACE}
        connection={GOOGLE}
        lastSignIn={
          <>
            <dt>Last sign-in</dt>
            <dd>LAST</dd>
          </>
        }
      />,
    );

    expect(card).toContain("Grace signs in through Google.");
    expect(card).toContain("<dt>Sign-in method</dt><dd>Google (Social)</dd><dt>Last sign-in</dt><dd>LAST</dd>");
    expect(card).not.toContain("<button");
  });

  it("names the connection as the account does when it cannot be read", () => {
    const card = html(<SignInCard user={{ ...GRACE, connection: "email" }} connection={null} />);

    expect(card).toContain("<dt>Sign-in method</dt><dd>email</dd>");
  });
});
