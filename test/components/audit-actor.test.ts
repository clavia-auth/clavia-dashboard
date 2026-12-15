import { describe, expect, it } from "vitest";

import { actorName, byActor, nameOrId } from "@/components/audit/actor";
import type { AuditEvent } from "@/core/management/schemas";

const ADA = "4a7c0e2b-0000-4000-8000-000000000001";
const NAMES = { users: { [ADA]: "ada@acme.example" }, clients: { acme_reports: "Acme Reports" } };
const NOBODY = { kind: "person", user_id: null, client_id: null, provisioning_token_id: null } as const;

function actor(changes: Partial<AuditEvent["actor"]>): AuditEvent["actor"] {
  return { ...NOBODY, ...changes };
}

describe("an actor, as every list names them", () => {
  it("names a person by their address", () => {
    expect(actorName(actor({ user_id: ADA }), NAMES)).toEqual({
      label: "ada@acme.example",
      mono: false,
      phrase: false,
    });
  });

  it("names a person the operator may not read by the start of their id, as the audit log filters on it", () => {
    expect(actorName(actor({ user_id: ADA }), { users: {}, clients: {} })).toEqual({
      label: "4a7c0e2b…",
      mono: true,
      phrase: false,
    });
  });

  it("says a person without an id is a person, not an operator: a sign-in's actor is who signs in", () => {
    expect(actorName(actor({}), NAMES)).toEqual({ label: "A person", mono: false, phrase: true });
  });

  it("names an application by its name, else by its id", () => {
    expect(actorName(actor({ kind: "application", client_id: "acme_reports" }), NAMES).label).toBe("Acme Reports");
    expect(actorName(actor({ kind: "application", client_id: "tpc_9f2b7d1c" }), NAMES)).toEqual({
      label: "tpc_9f2b7d1c",
      mono: true,
      phrase: false,
    });
    expect(actorName(actor({ kind: "application" }), NAMES).label).toBe("An application");
  });

  it("says a directory acted through its provisioning token", () => {
    expect(actorName(actor({ kind: "provisioning", provisioning_token_id: "t" }), NAMES).label).toBe("A directory");
  });

  it("names the system actor Clavia", () => {
    expect(actorName(actor({ kind: "system" }), NAMES)).toEqual({ label: "Clavia", mono: false, phrase: false });
  });

  it("says someone not signed in for the anonymous actor", () => {
    expect(actorName(actor({ kind: "anonymous" }), NAMES)).toEqual({
      label: "Someone not signed in",
      mono: false,
      phrase: true,
    });
  });

  it("carries the same words after “By”, a phrase lowered and a name kept as it is", () => {
    expect(byActor(actor({ user_id: ADA }), NAMES)).toBe("By ada@acme.example");
    expect(byActor(actor({ user_id: ADA }), { users: {}, clients: {} })).toBe("By 4a7c0e2b…");
    expect(byActor(actor({}), NAMES)).toBe("By a person");
    expect(byActor(actor({ kind: "application" }), NAMES)).toBe("By an application");
    expect(byActor(actor({ kind: "provisioning" }), NAMES)).toBe("By a directory");
    expect(byActor(actor({ kind: "system" }), NAMES)).toBe("By Clavia");
    expect(byActor(actor({ kind: "anonymous" }), NAMES)).toBe("By someone not signed in");
  });

  it("names or shows an id by one rule, for an actor and a target alike (#240)", () => {
    expect(nameOrId("Acme Reports", "acme_reports")).toEqual({ label: "Acme Reports", mono: false });
    expect(nameOrId(undefined, ADA)).toEqual({ label: "4a7c0e2b…", mono: true });
    expect(nameOrId(undefined, "short_id")).toEqual({ label: "short_id", mono: true });
  });
});
