import { describe, expect, it } from "vitest";

import {
  changeBarText,
  changesOf,
  consequencesOf,
  draftOf,
  isInPlay,
  keptOver,
  patchOf,
  type SettingsDraft,
} from "@/app/(console)/applications/[clientId]/settings";
import type { Client } from "@/core/management/schemas";

import { client } from "../support/clients";

const WEB = { confidential: true, dashboard: false };
const edit = (app: Client, changes: Partial<SettingsDraft>): SettingsDraft => ({ ...draftOf(app), ...changes });

describe("what counts as a change", () => {
  it("is nothing for the application as Clavia keeps it", () => {
    const app = client();

    expect(changesOf(app, draftOf(app), WEB)).toEqual([]);
  });

  it("reads lists as Clavia does: blank lines and the spaces around a URL are no change", () => {
    const app = client();
    const draft = edit(app, { redirect_uris: "  https://reports.acme.example/callback  \n\n", name: " Acme Reports " });

    expect(changesOf(app, draft, WEB)).toEqual([]);
  });

  it("takes the grants as a set, whatever order they were ticked in", () => {
    const app = client();
    const draft = edit(app, { grant_types: ["refresh_token", "authorization_code"] });

    expect(changesOf(app, draft, WEB)).toEqual([]);
  });

  it("counts each setting changed once, in the page's order, each described", () => {
    const app = client();
    const draft = edit(app, {
      dpop_bound_access_tokens: true,
      name: "Acme Reports 2",
      mfa_policy: "phishing_resistant",
      token_endpoint_auth_method: "client_secret_post",
    });

    expect(changesOf(app, draft, WEB).map(({ description }) => description)).toEqual([
      "Name changed",
      "Client authentication: Authorization header → form body",
      "Sign-in strength: any sign-in → a passkey",
      "Require DPoP turned on",
    ]);
  });

  it("forgets a setting the page no longer shows: PAR without the code grant", () => {
    const app = client();
    const draft = edit(app, { require_pushed_authorization_requests: true, grant_types: ["refresh_token"] });

    expect(changesOf(app, draft, WEB).map(({ setting }) => setting)).toEqual(["grant_types"]);
  });

  it("never counts the dashboard's own DPoP switch, nor a public application's PKCE or secret", () => {
    const app = client({ client_type: "public", token_endpoint_auth_method: "none" });
    const draft = edit(app, { dpop_bound_access_tokens: true, require_pkce: false });

    expect(changesOf(app, draft, { confidential: false, dashboard: true })).toEqual([]);
    expect(isInPlay("token_endpoint_auth_method", app, draft, { confidential: false, dashboard: false })).toBe(false);
  });

  it("keeps the sign-out settings in play while there is one to clear, even without the code grant", () => {
    const machine = client({ grant_types: ["client_credentials"], redirect_uris: [], response_types: [] });
    const told = client({ ...machine, backchannel_logout_uri: "https://jobs.example/logout" });

    expect(isInPlay("backchannel_logout_uri", machine, draftOf(machine), WEB)).toBe(false);
    expect(isInPlay("backchannel_logout_uri", told, draftOf(told), WEB)).toBe(true);
  });
});

describe("what saving sends", () => {
  it("is only what changed, as the Management API takes it", () => {
    const app = client();
    const draft = edit(app, {
      redirect_uris: "https://reports.acme.example/callback\nhttps://reports.acme.example/silent\n",
      backchannel_logout_uri: " https://reports.acme.example/logout ",
      dpop_bound_access_tokens: true,
    });

    expect(patchOf(draft, changesOf(app, draft, WEB))).toEqual({
      redirect_uris: ["https://reports.acme.example/callback", "https://reports.acme.example/silent"],
      dpop_bound_access_tokens: true,
      backchannel_logout_uri: "https://reports.acme.example/logout",
    });
  });

  it("clears the back-channel logout URI with null", () => {
    const app = client({ backchannel_logout_uri: "https://reports.acme.example/logout" });
    const draft = edit(app, { backchannel_logout_uri: "" });

    expect(patchOf(draft, changesOf(app, draft, WEB))).toEqual({ backchannel_logout_uri: null });
  });
});

describe("which changes ask first", () => {
  const asked = (app: Client, changes: Partial<SettingsDraft>) => {
    const draft = edit(app, changes);
    return consequencesOf(app, draft, changesOf(app, draft, WEB));
  };

  it("are DPoP, PAR, the sign-in strength and organizations, and nothing else", () => {
    const app = client();

    expect(asked(app, { name: "Reports", redirect_uris: "https://r.example/cb", require_pkce: false })).toEqual([]);
    expect(
      asked(app, {
        dpop_bound_access_tokens: true,
        require_pushed_authorization_requests: true,
        mfa_policy: "required",
      }).map(({ setting }) => setting),
    ).toEqual(["mfa_policy", "dpop_bound_access_tokens", "require_pushed_authorization_requests"]);
  });

  it("say that requiring DPoP refuses its token requests without a proof, and keeps the tokens it holds", () => {
    const [dpop] = asked(client(), { dpop_bound_access_tokens: true });

    expect(dpop?.stops).toBe(
      "Token requests from Acme Reports without a DPoP proof, from its next one: they are refused.",
    );
    expect(dpop?.keeps).toBe("The tokens it holds now, until they expire.");
  });

  it("say that requiring PAR refuses authorization requests not pushed", () => {
    const [par] = asked(client(), { require_pushed_authorization_requests: true });

    expect(par?.step).toContain("/oauth2/par");
    expect(par?.stops).toContain("they are refused (invalid_request)");
  });

  it("say that a stronger sign-in sends people through a second factor, or refuses them", () => {
    const [required] = asked(client(), { mfa_policy: "required" });
    const [passkey] = asked(client({ mfa_policy: "required" }), { mfa_policy: "phishing_resistant" });

    expect(required?.step).toContain("must give a second factor");
    expect(required?.stops).toContain("people who cannot give a second factor");
    expect(passkey?.step).toContain("must use a passkey");
    expect(passkey?.stops).toContain("while passkeys are turned off on the server");
  });

  it("leave out loosening: turning DPoP or PAR off, or a weaker sign-in, saves at once", () => {
    const strict = client({
      dpop_bound_access_tokens: true,
      require_pushed_authorization_requests: true,
      mfa_policy: "phishing_resistant",
    });

    expect(asked(strict, { dpop_bound_access_tokens: false })).toEqual([]);
    expect(asked(strict, { require_pushed_authorization_requests: false })).toEqual([]);
    expect(asked(strict, { mfa_policy: "required" })).toEqual([]);
    expect(asked(strict, { mfa_policy: "optional" })).toEqual([]);
  });

  it("speak only of the tightening in a change that mixes both", () => {
    const found = asked(client({ dpop_bound_access_tokens: true }), {
      dpop_bound_access_tokens: false,
      require_pushed_authorization_requests: true,
    });

    expect(found.map(({ setting }) => setting)).toEqual(["require_pushed_authorization_requests"]);
  });
});

describe("the change bar", () => {
  const bar = (app: Client, changes: Partial<SettingsDraft>) => {
    const draft = edit(app, changes);
    const found = changesOf(app, draft, WEB);
    return changeBarText(found, consequencesOf(app, draft, found), "Acme Reports");
  };

  it("names one change, and saves it at once when it breaks nothing", () => {
    expect(bar(client(), { name: "Reports" })).toEqual({
      title: "1 unsaved change: Name changed",
      body: "It applies from the next sign-in or token request.",
      saveLabel: "Save change",
    });
  });

  it("says what a risky change breaks, and that saving asks first", () => {
    const text = bar(client(), { dpop_bound_access_tokens: true });

    expect(text.title).toBe("1 unsaved change: Require DPoP turned on");
    expect(text.body).toBe(
      "Acme Reports must send a DPoP proof with every token request. If it does not yet, its token requests are refused as soon as you save. Saving asks you first.",
    );
    expect(text.saveLabel).toBe("Save change…");
  });

  it("saves a loosening at once, saying nothing of a risk", () => {
    expect(bar(client({ dpop_bound_access_tokens: true }), { dpop_bound_access_tokens: false })).toEqual({
      title: "1 unsaved change: Require DPoP turned off",
      body: "It applies from the next sign-in or token request.",
      saveLabel: "Save change",
    });
  });

  it("counts several changes, and names the risky ones", () => {
    const text = bar(client(), { name: "Reports", dpop_bound_access_tokens: true, mfa_policy: "required" });

    expect(text.title).toBe("3 unsaved changes");
    expect(text.body).toBe(
      "Sign-in strength and Require DPoP can stop Acme Reports working if it is not ready for them. Saving asks you first.",
    );
    expect(text.saveLabel).toBe("Save 3 changes…");
  });
});

describe("the draft over a newer copy, after a save refused because the application changed meanwhile", () => {
  it("keeps each setting the operator changed and shows the others as Clavia holds them now", () => {
    const before = client();
    const after = client({
      name: "Acme Reports (renamed)",
      backchannel_logout_uri: "https://reports.acme.example/bcl",
    });
    const mine = edit(before, { mfa_policy: "required", dpop_bound_access_tokens: true });

    const kept = keptOver(draftOf(before), mine, draftOf(after));

    expect(kept).toEqual({ ...draftOf(after), mfa_policy: "required", dpop_bound_access_tokens: true });
    // Saving again sends only the operator's changes: never the name someone else just gave it.
    expect(patchOf(kept, changesOf(after, kept, WEB))).toEqual({
      mfa_policy: "required",
      dpop_bound_access_tokens: true,
    });
  });

  it("reads a setting as Clavia does: a list only reworded in its blank lines is not the operator's change", () => {
    const before = client();
    const after = client({ redirect_uris: ["https://reports.acme.example/new-callback"] });
    const mine = edit(before, { redirect_uris: `${draftOf(before).redirect_uris}\n\n` });

    expect(keptOver(draftOf(before), mine, draftOf(after)).redirect_uris).toBe(
      "https://reports.acme.example/new-callback",
    );
  });

  it("keeps the operator's value where both changed the same setting", () => {
    const before = client();
    const mine = edit(before, { name: "Reports" });

    expect(keptOver(draftOf(before), mine, draftOf(client({ name: "Acme Reporting" }))).name).toBe("Reports");
  });
});

describe("whether requests name an organization", () => {
  it("is in play for an application signing people in or devices, or one that names organizations already", () => {
    const machine = client({ grant_types: ["client_credentials"] });

    expect(isInPlay("organization_usage", client(), draftOf(client()), WEB)).toBe(true);
    expect(isInPlay("organization_usage", machine, draftOf(machine), WEB)).toBe(false);
    const allowing = client({ grant_types: ["client_credentials"], organization_usage: "allow" });
    expect(isInPlay("organization_usage", allowing, draftOf(allowing), WEB)).toBe(true);
  });

  it("is described in words, and sent as Clavia takes it", () => {
    const app = client();
    const changes = changesOf(app, edit(app, { organization_usage: "allow" }), WEB);

    expect(changes.map((change) => change.description)).toEqual(["Organizations: never named → may be named"]);
    expect(patchOf(edit(app, { organization_usage: "allow" }), changes)).toEqual({ organization_usage: "allow" });
  });

  it("asks first when it refuses requests that worked: never naming one, or always", () => {
    const ask = (before: "deny" | "allow" | "require", after: "deny" | "allow" | "require") => {
      const app = client({ organization_usage: before });
      const draft = edit(app, { organization_usage: after });

      return consequencesOf(app, draft, changesOf(app, draft, WEB)).map((consequence) => consequence.summary);
    };

    expect(ask("deny", "allow")).toEqual([]);
    expect(ask("require", "allow")).toEqual([]);
    expect(ask("allow", "deny")).toEqual([
      "A request from Acme Reports naming an organization is refused as soon as you save.",
    ]);
    expect(ask("require", "deny")).toHaveLength(1);
    expect(ask("deny", "require")).toEqual([
      "Every request from Acme Reports must be for an organization from then on: people who sign in choose one, and a device naming none is refused.",
    ]);
    expect(ask("allow", "require")).toHaveLength(1);
  });
});
