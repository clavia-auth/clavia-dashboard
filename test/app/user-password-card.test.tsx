import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { PasswordCard } from "@/app/(console)/users/[userId]/password-card";
import { lastSignIn, signInDescription } from "@/app/(console)/users/[userId]/words";
import { TooltipProvider } from "@/components/ui/tooltip";
import type { User, UserSession } from "@/core/management/schemas";
import { IDLE } from "@/server/action-state";

vi.mock("@/app/(console)/users/actions", () => ({ setPassword: async () => IDLE }));

const GRACE: User = {
  id: "8d0f5a52-4a1c-4c4e-9d55-0d1b6a8f0c11",
  connection: "acme-workforce",
  email: "grace@acme.example",
  email_verified: true,
  is_active: true,
  has_password: true,
  password_changed_at: null,
  mfa_enrolled: true,
  passkey_count: 1,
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

const session = (created_at: string, amr: string[], connection = "acme-workforce"): UserSession => ({
  sid: `sid-${created_at}`,
  created_at,
  expires_at: "2026-12-14T21:12:00Z",
  amr,
  connection,
  clients: [],
});

const html = (card: React.ReactElement) =>
  renderToStaticMarkup(card).replaceAll("&#x27;", "'").replaceAll("&quot;", '"');

describe("how the Password card says a person signs in", () => {
  it("names the passkey first, the password beside it", () => {
    expect(signInDescription(GRACE)).toBe("Grace signs in with a passkey and has a password as well.");
  });

  it("names the authenticator app beside a password, when there is no passkey", () => {
    expect(signInDescription({ ...GRACE, passkey_count: 0 })).toBe(
      "Grace signs in with a password and an authenticator app.",
    );
    expect(signInDescription({ ...GRACE, passkey_count: 0, mfa_enrolled: false })).toBe(
      "Grace signs in with a password.",
    );
  });

  it("says when there is no password", () => {
    expect(signInDescription({ ...GRACE, has_password: false })).toBe(
      "Grace signs in with a passkey and has no password.",
    );
    expect(signInDescription({ ...GRACE, has_password: false, passkey_count: 0, mfa_enrolled: false })).toBe(
      "Grace has neither a password nor a passkey.",
    );
  });

  it("calls the person as the other tabs do", () => {
    expect(signInDescription({ ...GRACE, given_name: null, name: null, passkey_count: 0, mfa_enrolled: false })).toBe(
      "grace@acme.example signs in with a password.",
    );
  });
});

describe("the Password card's last sign-in", () => {
  it("is the newest open session, and how it was made", () => {
    expect(
      lastSignIn([session("2026-12-13T08:00:00Z", ["pwd"]), session("2026-12-14T09:12:00Z", ["hwk", "user", "mfa"])]),
    ).toEqual({ at: "2026-12-14T09:12:00Z", how: "with a passkey" });
    expect(lastSignIn([session("2026-12-14T09:12:00Z", ["pwd", "otp", "mfa"])])).toEqual({
      at: "2026-12-14T09:12:00Z",
      how: "with a password and a one-time code",
    });
  });

  it("names the connection that vouched for an external sign-in", () => {
    expect(lastSignIn([session("2026-12-14T09:12:00Z", ["ext"], "google")])?.how).toBe("through google");
  });

  it("says nothing of how when Clavia recorded no factor of its own", () => {
    expect(lastSignIn([session("2026-12-14T09:12:00Z", [])])).toEqual({ at: "2026-12-14T09:12:00Z", how: null });
  });

  it("is unknown once every session has ended", () => {
    expect(lastSignIn([])).toBeNull();
  });
});

describe("the Password card", () => {
  it("says how the person signs in, the facts the API gives, and offers both actions", () => {
    const card = html(
      <PasswordCard
        user={GRACE}
        canSetPassword
        canSendLink
        lastSignIn={
          <>
            <dt>Last sign-in</dt>
            <dd>LAST</dd>
          </>
        }
      />,
    );

    expect(card).toContain("Grace signs in with a passkey and has a password as well.");
    expect(card).toContain("<dt>Password</dt><dd>Set</dd><dt>Last sign-in</dt><dd>LAST</dd>");
    expect(card).toContain("Send a password reset link…");
    expect(card).toContain("Set a new password…");
    expect(card).not.toContain("Read only");
  });

  it("says when the password was set, the exact time on hover", () => {
    const card = html(
      <TooltipProvider>
        <PasswordCard user={{ ...GRACE, password_changed_at: "2026-11-02T08:30:00Z" }} canSetPassword canSendLink />
      </TooltipProvider>,
    );

    expect(card).toMatch(/<dt>Password<\/dt><dd>Set <time[^>]* datetime="2026-11-02T08:30:00Z"/i);
  });

  it("says only that it is set when Clavia does not know when", () => {
    expect(html(<PasswordCard user={GRACE} canSetPassword canSendLink />)).toContain("<dt>Password</dt><dd>Set</dd>");
  });

  it("says only that it is set to a Clavia that sends no date at all (0.13)", () => {
    const older = Object.fromEntries(Object.entries(GRACE).filter(([key]) => key !== "password_changed_at")) as User;

    expect(html(<PasswordCard user={older} canSetPassword canSendLink />)).toContain("<dt>Password</dt><dd>Set</dd>");
  });

  it("offers a password and an invitation to an account without one", () => {
    const card = html(<PasswordCard user={{ ...GRACE, has_password: false }} canSetPassword canSendLink />);

    expect(card).toContain("<dt>Password</dt><dd>None</dd>");
    expect(card).toContain("Send an invitation…");
    expect(card).toContain("Set a password…");
  });

  it("shows no action without update:users or create:user_tickets, and says why", () => {
    const card = html(<PasswordCard user={GRACE} canSetPassword={false} canSendLink={false} />);

    expect(card).toContain("Read only");
    expect(card).toContain("update:users</code>, which setting a password needs.");
    expect(card).not.toContain("cl-card-foot");
    expect(card).not.toContain("<button");
    // The facts are still there to read.
    expect(card).toContain("<dt>Password</dt><dd>Set</dd>");
  });

  it("keeps the link for an operator who may send it but not set a password", () => {
    const card = html(<PasswordCard user={GRACE} canSetPassword={false} canSendLink />);

    expect(card).toContain("Send a password reset link…");
    expect(card).not.toContain("Set a new password…");
  });

  it("offers no link to a deactivated account, which Clavia would refuse", () => {
    const card = html(<PasswordCard user={{ ...GRACE, is_active: false }} canSetPassword canSendLink />);

    expect(card).not.toContain("Send a password reset link…");
    expect(card).toContain("Set a new password…");
  });
});
