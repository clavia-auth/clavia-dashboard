import { describe, expect, it } from "vitest";

import {
  applicationItem,
  isSearchable,
  pagesMatching,
  personItem,
  rankPeople,
  requestedDialog,
  USER_DIALOGS,
} from "@/core/finder";
import type { ManagementScope } from "@/core/management/schemas";

const every = { can: () => true, subject: "ada" };
const holding = (...scopes: ManagementScope[]) => ({
  can: (scope: ManagementScope) => scopes.includes(scope),
  subject: "ada",
});
const grace = {
  id: "3f2a",
  name: "Grace Hopper",
  email: "grace@acme.example",
  is_active: true,
  has_password: true,
  mfa_enrolled: true,
  connection: "acme-workforce",
};

describe("a person in the finder", () => {
  it("links to their page, and offers what the operator may do to the account", () => {
    const item = personItem(grace, every);

    expect(item.href).toBe("/users/3f2a");
    expect(item.detail).toBe("grace@acme.example · acme-workforce");
    expect(item.actions).toEqual([
      { label: "Send Grace Hopper a password reset link", href: "/users/3f2a?do=password-link" },
      { label: "Reset Grace Hopper's two-factor", href: "/users/3f2a?do=reset-mfa" },
      { label: "Deactivate Grace Hopper", href: "/users/3f2a?do=deactivate" },
    ]);
  });

  it("offers nothing the operator's token does not reach", () => {
    expect(personItem(grace, holding("read:users")).actions).toEqual([]);
    expect(personItem(grace, holding("create:user_tickets")).actions.map((a) => a.label)).toEqual([
      "Send Grace Hopper a password reset link",
    ]);
  });

  it("offers what the account's state allows", () => {
    const inactive = personItem({ ...grace, is_active: false, mfa_enrolled: false }, every);
    expect(inactive.actions).toEqual([]);

    const invited = personItem({ ...grace, has_password: false }, every);
    expect(invited.actions[0]?.label).toBe("Invite Grace Hopper to choose a password");
  });

  it("never offers operators to deactivate themselves", () => {
    expect(personItem(grace, { ...every, subject: "3f2a" }).actions.map((a) => a.label)).not.toContain(
      "Deactivate Grace Hopper",
    );
  });
});

describe("an application in the finder", () => {
  it("offers to rotate a confidential application's secret", () => {
    expect(
      applicationItem({ client_id: "acme-reports", name: "Acme Reports", client_type: "confidential" }, every).actions,
    ).toEqual([{ label: "Rotate the client secret of Acme Reports", href: "/applications/acme-reports?do=rotate" }]);
  });

  it("offers nothing for a public one, which has no secret", () => {
    expect(
      applicationItem({ client_id: "acme-mobile", name: "Acme Mobile", client_type: "public" }, every).actions,
    ).toEqual([]);
  });
});

describe("the finder's order and matches", () => {
  it("puts whoever has exactly the address typed first", () => {
    const people = [{ email: "grace.h@acme.example" }, { email: "Grace@acme.example" }];
    expect(rankPeople(people, " grace@ACME.example ").map((p) => p.email)).toEqual([
      "Grace@acme.example",
      "grace.h@acme.example",
    ]);
  });

  it("searches from two characters", () => {
    expect(isSearchable("g")).toBe(false);
    expect(isSearchable(" gr ")).toBe(true);
  });

  it("finds a page by any words of its title or description", () => {
    const sections = [
      { title: "APIs", description: "What tokens are for (resource servers)" },
      { title: "Keys", description: "Signing, encryption and SAML keys" },
    ];
    expect(pagesMatching("resource server", sections).map((s) => s.title)).toEqual(["APIs"]);
    expect(pagesMatching("SAML", sections).map((s) => s.title)).toEqual(["Keys"]);
  });

  it("opens only a confirmation the page knows", () => {
    expect(requestedDialog("reset-mfa", USER_DIALOGS)).toBe("reset-mfa");
    expect(requestedDialog("delete", USER_DIALOGS)).toBeNull();
    expect(requestedDialog(null, USER_DIALOGS)).toBeNull();
  });
});
