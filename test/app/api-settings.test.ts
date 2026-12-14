import { describe, expect, it } from "vitest";

import { changeBarText, changesOf, consequencesOf, draftOf, patchOf } from "@/app/(console)/apis/[apiId]/settings";
import { isChanged, listed, permissionsChange } from "@/app/(console)/apis/[apiId]/permissions/permissions";
import type { ResourceServer } from "@/core/management/schemas";

const API = {
  id: "rs_reports",
  identifier: "https://api.acme.example/reports",
  name: "Reports API",
  permissions: [
    { value: "read:reports", description: "Read reports" },
    { value: "export:reports", description: "Export reports as CSV" },
  ],
  is_system: false,
  enforce_policies: false,
  allow_skipping_consent: true,
  allow_openly_registered_clients: true,
  user_access: "all",
  access_token_format: "jwt",
  mfa_policy: "optional",
  created_at: "2026-03-14T09:00:00Z",
  claims: [],
} as ResourceServer;

describe("an API's Settings tab", () => {
  it("counts only what changed, and sends only that", () => {
    const draft = { ...draftOf(API), name: " Reports ", allow_skipping_consent: false };
    const changes = changesOf(API, draft);

    expect(changes.map((change) => change.description)).toEqual([
      "Name changed",
      "Your applications skip consent turned off",
    ]);
    expect(patchOf(draft, changes)).toEqual({ name: "Reports", allow_skipping_consent: false });
    expect(changeBarText(changes, consequencesOf(API, draft, changes))).toEqual({
      title: "2 unsaved changes",
      body: "Saved together, they apply from the next token request.",
      saveLabel: "Save 2 changes",
    });
  });

  it("asks first when the format becomes opaque, and says the API must call introspection", () => {
    const draft = { ...draftOf(API), access_token_format: "opaque" as const };
    const changes = changesOf(API, draft);
    const consequences = consequencesOf(API, draft, changes);
    const bar = changeBarText(changes, consequences);

    expect(bar.title).toBe("Token format: JWT → Opaque");
    expect(bar.body).toBe(
      "Reports API must call introspection for every token from now on. Tokens issued before keep their format until they expire. Saving asks you first.",
    );
    expect(bar.saveLabel).toBe("Save change…");
    expect(consequences[0]?.asks?.stops).toContain("only checks JWTs");
  });

  it("saves a move to JWTs at once, saying what the API may then do and what revocation no longer reaches", () => {
    const opaque = { ...API, access_token_format: "opaque" as const };
    const draft = { ...draftOf(opaque), access_token_format: "jwt" as const };
    const changes = changesOf(opaque, draft);
    const consequences = consequencesOf(opaque, draft, changes);
    const bar = changeBarText(changes, consequences);

    expect(consequences.every((consequence) => consequence.asks === null)).toBe(true);
    expect(bar.body).toContain("may check tokens itself from now on, against Clavia's published keys");
    expect(bar.body).toContain("A token revoked keeps working wherever it is checked alone");
    expect(bar.saveLabel).toBe("Save change");
  });

  it("asks before roles are enforced, unvetted applications refused or a stronger sign-in required, never after", () => {
    const tighter = {
      ...draftOf(API),
      enforce_policies: true,
      allow_openly_registered_clients: false,
      mfa_policy: "phishing_resistant" as const,
    };
    const asked = consequencesOf(API, tighter, changesOf(API, tighter));
    expect(asked.map((each) => [each.setting, each.asks !== null])).toEqual([
      ["enforce_policies", true],
      ["allow_openly_registered_clients", true],
      ["mfa_policy", true],
    ]);

    const strict = {
      ...API,
      enforce_policies: true,
      allow_openly_registered_clients: false,
      mfa_policy: "required" as const,
    };
    const looser = {
      ...draftOf(strict),
      enforce_policies: false,
      allow_openly_registered_clients: true,
      mfa_policy: "optional" as const,
    };
    expect(consequencesOf(strict, looser, changesOf(strict, looser))).toEqual([]);
  });

  it("never sends a system API's policies, which are the server's", () => {
    const system = { ...API, is_system: true };
    const draft = {
      ...draftOf(system),
      enforce_policies: true,
      allow_skipping_consent: false,
      mfa_policy: "required" as const,
    };

    expect(changesOf(system, draft).map((change) => change.setting)).toEqual(["mfa_policy"]);
  });
});

describe("an API's Permissions tab", () => {
  it("knows what the table adds, removes and describes anew, a renamed value being one of each", () => {
    expect(
      permissionsChange(API.permissions, [
        { value: " read:reports ", description: "Read every report" },
        { value: "export:csv", description: "Export reports as CSV" },
        { value: "  ", description: "" },
      ]),
    ).toEqual({ added: ["export:csv"], removed: ["export:reports"], described: ["read:reports"] });
  });

  it("knows a blank row is a change to discard, though it changes no permission", () => {
    const rows = [...API.permissions, { value: "", description: "" }];

    expect(isChanged(API.permissions, rows)).toBe(true);
    expect(permissionsChange(API.permissions, rows)).toEqual({ added: [], removed: [], described: [] });
    expect(isChanged(API.permissions, API.permissions)).toBe(false);
  });

  it("lists values in a sentence", () => {
    expect(listed(["a"])).toBe("a");
    expect(listed(["a", "b", "c"])).toBe("a, b and c");
  });
});
