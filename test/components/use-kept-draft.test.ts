import { beforeEach, describe, expect, it, vi } from "vitest";

import { draftOf, keptOver } from "@/app/(console)/applications/[clientId]/settings";
import { type ConnectionDraft, connectionPatchOf, keptConnection } from "@/app/(console)/connections/[name]/settings";
import { type ActionState, IDLE } from "@/server/action-state";

import { client } from "../support/clients";

/** React's state, as one component keeps it across its renders: one cell per useState call, in order. */
const cells = vi.hoisted(() => ({ values: [] as unknown[], index: 0 }));

vi.mock("react", () => ({
  useState: <T>(initial: T | (() => T)) => {
    const at = cells.index++;
    if (!(at in cells.values)) cells.values[at] = typeof initial === "function" ? (initial as () => T)() : initial;

    return [
      cells.values[at] as T,
      (next: T | ((current: T) => T)) =>
        (cells.values[at] = typeof next === "function" ? (next as (current: T) => T)(cells.values[at] as T) : next),
    ] as const;
  },
}));

const { useKeptDraft } = await import("@/components/app/use-kept-draft");

/** A form calling the hook, rendered once. */
function Form<D>(copy: D, state: ActionState, pending: boolean, keep: (base: D, mine: D, theirs: D) => D) {
  cells.index = 0;

  return useKeptDraft(copy, state, pending, keep);
}

/** The form rendered until it settles, as React renders it again after a state set in render. */
function render<D>(copy: D, state: ActionState, pending: boolean, keep: (base: D, mine: D, theirs: D) => D) {
  for (;;) {
    const before = JSON.stringify(cells.values);
    const kept = Form(copy, state, pending, keep);
    if (JSON.stringify(cells.values) === before) return kept;
  }
}

const refused = (at: number): ActionState => ({
  status: "error",
  message: "This sign-in method was changed while you were editing it.",
  fields: {},
  at,
  reloaded: true,
});
const saved = (at: number): ActionState => ({ status: "success", message: "Settings saved.", at });

/** The connection form's draft, as `connectionDraftOf` reads a password pool. */
const pool = (changes: Partial<ConnectionDraft> = {}): ConnectionDraft => ({
  display_name: "Customers",
  is_domain_connection: false,
  allow_sign_up: false,
  require_verified_email: true,
  offer_passkeys: false,
  require_provisioning: false,
  oidc_issuer: "",
  oidc_client_id: "",
  oidc_client_secret: "",
  oidc_scope: "",
  ...changes,
});

/** The operator types a new display name, then saves: the save is on its way. */
function editAndSave() {
  const { setDraft } = render(pool(), IDLE, false, keptConnection);
  setDraft((current) => ({ ...current, display_name: "Acme customers" }));
  render(pool(), IDLE, true, keptConnection);
}

describe("a form's draft of what Clavia holds", () => {
  beforeEach(() => {
    cells.values = [];
  });

  it("starts from Clavia's copy, and again from each new copy, as before (a save, a page read again)", () => {
    const { setDraft } = render(pool(), IDLE, false, keptConnection);
    setDraft((current) => ({ ...current, display_name: "Acme customers" }));

    expect(render(pool(), IDLE, false, keptConnection).draft.display_name).toBe("Acme customers");
    expect(render(pool({ offer_passkeys: true }), IDLE, false, keptConnection).draft).toEqual(
      pool({ offer_passkeys: true }),
    );
  });

  it("starts the next copy afresh after a save that went through", () => {
    editAndSave();

    const { draft } = render(pool({ display_name: "Acme customers" }), saved(1), false, keptConnection);

    expect(draft).toEqual(pool({ display_name: "Acme customers" }));
  });

  it("starts again from the copy after a save that went through, even when the copy reads the same", () => {
    editAndSave();

    expect(render(pool(), saved(1), false, keptConnection).draft).toEqual(pool());
  });

  it("waits for the save to settle before starting again, then starts from the copy read again", () => {
    editAndSave();

    expect(render(pool(), saved(1), true, keptConnection).draft.display_name).toBe("Acme customers");
    expect(render(pool({ display_name: "Acme customers" }), saved(1), false, keptConnection).draft).toEqual(
      pool({ display_name: "Acme customers" }),
    );
  });

  describe("a secret Clavia never gives back (an OpenID provider's client secret)", () => {
    const oidc = (changes: Partial<ConnectionDraft> = {}) =>
      pool({ oidc_issuer: "https://acme.okta.example", oidc_client_id: "0oa1", ...changes });

    /** The operator types a new client secret, the only change, then saves. */
    function typeSecretAndSave() {
      const { setDraft } = render(oidc(), IDLE, false, keptConnection);
      setDraft((current) => ({ ...current, oidc_client_secret: "not-a-real-secret" }));
      expect(connectionPatchOf("oidc", oidc(), render(oidc(), IDLE, false, keptConnection).draft)).toEqual({
        oidc_client_secret: "not-a-real-secret",
      });
      render(oidc(), IDLE, true, keptConnection);
    }

    it("is gone from the field once saved, though the copy reads the same, and the next save does not send it", () => {
      typeSecretAndSave();

      // Clavia's copy is the same after the save: it never shows the secret.
      const { draft } = render(oidc(), saved(1), false, keptConnection);

      expect(draft.oidc_client_secret).toBe("");
      expect(connectionPatchOf("oidc", oidc(), draft)).toEqual({});
    });

    it("is kept to send again when the save is refused as changed meanwhile, and dropped by discarding", () => {
      typeSecretAndSave();

      const theirs = oidc({ display_name: "Okta workforce" });
      const { draft, discard } = render(theirs, refused(1), false, keptConnection);
      expect(draft.oidc_client_secret).toBe("not-a-real-secret");
      expect(connectionPatchOf("oidc", theirs, draft)).toEqual({ oidc_client_secret: "not-a-real-secret" });

      discard();
      expect(render(theirs, refused(1), false, keptConnection).draft.oidc_client_secret).toBe("");
    });
  });

  describe("after a save refused because the record changed meanwhile (issue 256)", () => {
    const theirs = pool({ is_domain_connection: true, offer_passkeys: true });
    const kept = pool({ is_domain_connection: true, offer_passkeys: true, display_name: "Acme customers" });

    it("keeps the operator's change over the copy read again, which shows the other change", () => {
      editAndSave();

      expect(render(theirs, refused(1), false, keptConnection).draft).toEqual(kept);
    });

    it("keeps it when the copy read again comes while the save is still on its way", () => {
      editAndSave();

      expect(render(theirs, IDLE, true, keptConnection).draft.display_name).toBe("Acme customers");
      expect(render(theirs, refused(1), false, keptConnection).draft).toEqual(kept);
    });

    it("keeps it when the refusal comes before the copy read again", () => {
      editAndSave();

      expect(render(pool(), refused(1), false, keptConnection).draft.display_name).toBe("Acme customers");
      expect(render(theirs, refused(1), false, keptConnection).draft).toEqual(kept);
    });

    it("keeps the operator's value where both changed the same setting, and discards back to the copy", () => {
      editAndSave();

      const { draft, discard } = render(pool({ display_name: "Shop" }), refused(1), false, keptConnection);
      expect(draft.display_name).toBe("Acme customers");

      discard();
      expect(render(pool({ display_name: "Shop" }), refused(1), false, keptConnection).draft).toEqual(
        pool({ display_name: "Shop" }),
      );
    });

    it("moves the application's settings the same way: each setting changed kept, the others Clavia's", () => {
      const before = client();
      const after = client({ name: "Acme Reports (renamed)", require_pushed_authorization_requests: true });
      const { setDraft } = render(draftOf(before), IDLE, false, keptOver);
      setDraft((current) => ({ ...current, mfa_policy: "required", redirect_uris: `${current.redirect_uris}\n` }));
      render(draftOf(before), IDLE, true, keptOver);

      const { draft } = render(draftOf(after), refused(1), false, keptOver);

      expect(draft).toEqual({ ...draftOf(after), mfa_policy: "required" });
    });
  });
});
