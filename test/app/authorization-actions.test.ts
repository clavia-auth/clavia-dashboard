import type { CurrentSession } from "@clavia-auth/core";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { OpenFgaModelLanguage } from "@/adapters/openfga/openfga-model-language";
import { ManagementError } from "@/core/management/errors";
import type { AuthorizationApi } from "@/core/management/management-api";
import type { Client, ResourceServerAuthorization, User } from "@/core/management/schemas";
import { Operator } from "@/core/operator";

// The actions run as they do in Next, with the operator and the Management API replaced by doubles, and Next's
// navigation recorded instead of thrown. The model language is the real one: OpenFGA's own grammar.
const navigation = vi.hoisted(() => ({ refreshed: 0 }));
const context = vi.hoisted(() => ({
  authorization: {} as Partial<AuthorizationApi>,
  users: {} as Record<string, unknown>,
  clients: {} as Record<string, unknown>,
  scopes: [] as string[],
}));

vi.mock("next/navigation", () => ({ redirect: () => {}, unstable_rethrow: () => {} }));
vi.mock("next/cache", () => ({
  refresh: () => {
    navigation.refreshed++;
  },
}));
vi.mock("@/server/container", () => ({ modelLanguage: () => new OpenFgaModelLanguage() }));
vi.mock("@/server/operator", () => ({
  signedIn: async () => ({
    operator: Operator.of({
      person: { sub: "operator-1", name: null, email: null, email_verified: null, picture: null },
      scopes: context.scopes,
      data: null,
    } satisfies CurrentSession),
    api: { authorization: context.authorization, users: context.users, clients: context.clients },
    signedInAt: 0,
    amr: [],
  }),
  stepUp: async () => {},
}));

const { checkModel, deleteAuthorizationStore, saveAuthorization, tryDecision, turnOffAuthorization } =
  await import("@/app/(console)/apis/[apiId]/authorization/actions");

const IDLE = { status: "idle" } as const;
const MODEL = `model
  schema 1.1

type user

type report
  relations
    define owner: [user]
    define viewer: [user] or owner
`;
const BROKEN = "model\n  schema 1.1\ntype user\ntype document\n  relations\n    define viewer: [user";
const IN_FORCE = { model_id: "01JF3KZ8V2Q7M4N6P1R3T5W8Q2", enabled: true } as ResourceServerAuthorization;
/** The version a decision was asked against: an older one than the version in force, as when one is saved meanwhile. */
const ANSWERED = "01JE9XB4C6D8F0G2H4J6K8M0N1";

function form(values: Record<string, string | string[]>): FormData {
  const data = new FormData();
  for (const [name, value] of Object.entries(values)) {
    for (const each of Array.isArray(value) ? value : [value]) data.append(name, each);
  }

  return data;
}

beforeEach(() => {
  navigation.refreshed = 0;
  context.authorization = {};
  context.users = {};
  context.clients = {};
  context.scopes = ["update:resource_servers", "read:relationships", "read:users", "read:clients"];
});

describe("checking a model as it is typed", () => {
  it("says where a refused model is wrong, by line and column", async () => {
    const problems = await checkModel(BROKEN);

    expect(problems.length).toBeGreaterThan(0);
    expect(problems[0]).toMatchObject({ line: 6 });
    expect(problems[0]!.column).toEqual(expect.any(Number));
  });

  it("finds nothing in a model that reads, nor in an empty one", async () => {
    expect(await checkModel(MODEL)).toEqual([]);
    expect(await checkModel("  \n")).toEqual([]);
  });

  it("refuses a model past OpenFGA's limit without reading it", async () => {
    expect(await checkModel("x".repeat(256 * 1024 + 1))).toEqual([
      { line: null, column: null, message: "A model is 256 KiB at most." },
    ]);
  });
});

describe("saving the model", () => {
  it("sends it as OpenFGA's JSON with the clients and the reasons, and puts it in force", async () => {
    const put = vi.fn(async () => IN_FORCE);
    context.authorization = { put };

    const state = await saveAuthorization(
      "rs_reports",
      IDLE,
      form({ model: MODEL, clients: ["reports-backend", "billing-sync"], denial_reasons: "on" }),
    );

    expect(state).toMatchObject({ status: "success", message: expect.stringMatching(/put in force/) });
    expect(put).toHaveBeenCalledWith("rs_reports", {
      model: expect.objectContaining({ schema_version: "1.1" }),
      clients: ["reports-backend", "billing-sync"],
      denial_reasons: true,
    });
    expect(navigation.refreshed).toBe(1);
  });

  it("never sends a model whose syntax is wrong, and says on which line it is", async () => {
    const put = vi.fn();
    context.authorization = { put };

    const state = await saveAuthorization("rs_reports", IDLE, form({ model: BROKEN }));

    expect(put).not.toHaveBeenCalled();
    expect(state.status).toBe("error");
    expect(state.status === "error" && state.fields.model).toMatch(/^Line 6, column \d+: /);
    expect(state.problems?.[0]).toMatchObject({ line: 6 });
  });

  it("shows the engine's refusal on the model", async () => {
    context.authorization = {
      put: async () => {
        throw new ManagementError("invalid", "The request does not satisfy the contract.", [
          { pointer: "/model", parameter: null, detail: "type_not_found" },
        ]);
      },
    };

    const state = await saveAuthorization("rs_reports", IDLE, form({ model: MODEL }));

    expect(state).toMatchObject({ status: "error", fields: { model: "type_not_found" } });
  });
});

describe("switching off and deleting the store", () => {
  it("switches off and keeps the store: the store is never deleted for it", async () => {
    const turnOff = vi.fn(async () => {});
    const deleteStore = vi.fn(async () => {});
    context.authorization = { turnOff, deleteStore };

    const state = await turnOffAuthorization("rs_reports");

    expect(turnOff).toHaveBeenCalledWith("rs_reports");
    expect(deleteStore).not.toHaveBeenCalled();
    expect(state).toMatchObject({ status: "success", message: expect.stringMatching(/Every decision is refused/) });
  });

  it("deletes the store, the one call that sends confirm=delete", async () => {
    const turnOff = vi.fn(async () => {});
    const deleteStore = vi.fn(async () => {});
    context.authorization = { turnOff, deleteStore };

    const state = await deleteAuthorizationStore("rs_reports");

    expect(deleteStore).toHaveBeenCalledWith("rs_reports");
    expect(turnOff).not.toHaveBeenCalled();
    expect(state).toMatchObject({ status: "success" });
    expect(navigation.refreshed).toBe(1);
  });
});

describe("trying a decision", () => {
  const question = (changes: Record<string, string> = {}) =>
    form({
      subject_type: "user",
      subject: "alan@acme.example",
      action: "viewer",
      resource_type: "report",
      resource: "q4-revenue",
      ...changes,
    });

  it("names the person found by address, and the version of the model the answer names", async () => {
    const evaluate = vi.fn(async () => ({
      decision: false,
      context: { reason: "no_relation" as const, model_id: ANSWERED },
    }));
    const get = vi.fn(async () => IN_FORCE);
    context.authorization = { evaluate, get };
    context.users = {
      list: async () => ({
        items: [{ id: "u-alan", email: "alan@acme.example", name: "Alan Turing" } as User],
        total: 1,
        page: 1,
        per_page: 10,
      }),
    };

    const trial = await tryDecision("rs_reports", IDLE, question());

    expect(evaluate).toHaveBeenCalledWith("rs_reports", {
      subject: { type: "user", id: "u-alan" },
      action: { name: "viewer" },
      resource: { type: "report", id: "q4-revenue" },
    });
    expect(trial).toMatchObject({
      status: "answered",
      decision: false,
      reason: "no_relation",
      subject: "Alan Turing",
      relation: "viewer",
      resource: "report:q4-revenue",
      modelId: ANSWERED,
    });
    expect(get).not.toHaveBeenCalled();
  });

  it("names an application by its id where the operator may read it, and the version that permitted it", async () => {
    context.authorization = { evaluate: async () => ({ decision: true, context: { model_id: ANSWERED } }) };
    context.clients = { get: async () => ({ client_id: "reports-backend", name: "Reports back end" }) as Client };

    const trial = await tryDecision(
      "rs_reports",
      IDLE,
      question({ subject_type: "client", subject: "reports-backend" }),
    );

    expect(trial).toMatchObject({
      status: "answered",
      decision: true,
      reason: null,
      subject: "Reports back end",
      modelId: ANSWERED,
    });
  });

  it("shows a subject by what was typed where Clavia does not name it", async () => {
    context.authorization = { evaluate: async () => ({ decision: true, context: { model_id: ANSWERED } }) };
    context.clients = {
      get: async () => {
        throw new ManagementError("not_found", "Not found.");
      },
    };

    const trial = await tryDecision("rs_reports", IDLE, question({ subject_type: "client", subject: "gone" }));

    expect(trial).toMatchObject({ status: "answered", subject: "client:gone", modelId: ANSWERED });
  });

  it("asks for the id where the operator cannot look people up", async () => {
    context.scopes = ["read:relationships"];
    const evaluate = vi.fn();
    context.authorization = { evaluate };

    const trial = await tryDecision("rs_reports", IDLE, question());

    expect(evaluate).not.toHaveBeenCalled();
    expect(trial).toMatchObject({ status: "error", fields: { subject: expect.stringMatching(/read:users/) } });
  });
});
