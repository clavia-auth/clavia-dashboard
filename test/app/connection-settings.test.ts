import { describe, expect, it } from "vitest";

import {
  type ConnectionDraft,
  connectionDraftOf,
  connectionPatchOf,
  keptConnection,
  settingsOf,
} from "@/app/(console)/connections/[name]/settings";
import type { Connection } from "@/core/management/schemas";

function connection(changes: Partial<Connection> = {}): Connection {
  return {
    name: "okta",
    display_name: "Okta",
    strategy: "oidc",
    is_enabled: true,
    is_domain_connection: false,
    allow_sign_up: false,
    require_verified_email: false,
    require_provisioning: false,
    offer_passkeys: false,
    configured: true,
    usable: true,
    oidc_issuer: "https://acme.okta.example",
    oidc_client_id: "0oa1",
    oidc_scope: null,
    saml: null,
    created_at: "2026-01-15T10:00:00Z",
    ...changes,
  };
}

const copy = connectionDraftOf(connection());
const edit = (changes: Partial<ConnectionDraft>): ConnectionDraft => ({ ...copy, ...changes });

describe("the settings a sign-in method's card has", () => {
  it("are its kind's, and never whether it is on", () => {
    expect(settingsOf("database")).toEqual([
      "display_name",
      "is_domain_connection",
      "allow_sign_up",
      "require_verified_email",
      "offer_passkeys",
    ]);
    expect(settingsOf("passwordless")).toEqual(["display_name", "is_domain_connection", "offer_passkeys"]);
    expect(settingsOf("saml")).toEqual(["display_name", "is_domain_connection", "require_provisioning"]);
    expect(settingsOf("oidc")).toContain("oidc_client_secret");
    expect(settingsOf("social")).toEqual(["display_name", "is_domain_connection"]);
  });
});

describe("what the card sends", () => {
  it("is nothing for the sign-in method as Clavia keeps it, the spaces around a field aside", () => {
    expect(connectionPatchOf("oidc", copy, copy)).toEqual({});
    expect(connectionPatchOf("oidc", copy, edit({ display_name: " Okta " }))).toEqual({});
  });

  it("is only what changed, trimmed", () => {
    expect(
      connectionPatchOf(
        "oidc",
        copy,
        edit({ is_domain_connection: true, oidc_scope: " openid email ", display_name: "" }),
      ),
    ).toEqual({ is_domain_connection: true, oidc_scope: "openid email", display_name: "" });
  });

  it("sends a new client secret, and leaves the one Clavia holds, or an emptied provider field, alone", () => {
    expect(connectionPatchOf("oidc", copy, edit({ oidc_client_secret: "not-a-real-secret" }))).toEqual({
      oidc_client_secret: "not-a-real-secret",
    });
    expect(connectionPatchOf("oidc", copy, edit({ oidc_client_id: "" }))).toEqual({});
  });

  it("never sends a setting its kind does not have", () => {
    expect(connectionPatchOf("social", copy, edit({ offer_passkeys: true, allow_sign_up: true }))).toEqual({});
  });
});

describe("the card over a newer copy, after a save refused because the sign-in method changed meanwhile", () => {
  it("keeps what the operator changed, shows the rest as it is now, and sends only the operator's change again", () => {
    const theirs = connectionDraftOf(connection({ display_name: "Okta workforce", require_provisioning: true }));
    const kept = keptConnection(
      copy,
      edit({ oidc_scope: "openid email", oidc_client_secret: "not-a-real-secret" }),
      theirs,
    );

    expect(kept).toEqual({ ...theirs, oidc_scope: "openid email", oidc_client_secret: "not-a-real-secret" });
    expect(connectionPatchOf("oidc", theirs, kept)).toEqual({
      oidc_scope: "openid email",
      oidc_client_secret: "not-a-real-secret",
    });
  });
});
