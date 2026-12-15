import { beforeEach, describe, expect, it, vi } from "vitest";

import { OpenFgaModelLanguage } from "@/adapters/openfga/openfga-model-language";
import { ConsequenceDialog } from "@/components/clavia";
import type {
  AuthorizationModel,
  ManagementScope,
  ResourceServer,
  ResourceServerAuthorization,
} from "@/core/management/schemas";
import { ManagementError } from "@/core/management/errors";
import { IDLE } from "@/server/action-state";

import { renderWhole } from "../support/render";

// The views render as Next renders them on the server, with the operator and the Management API replaced by doubles.
const signedIn = vi.hoisted(() => ({ scopes: [] as ManagementScope[], api: {} as Record<string, unknown> }));
const address = vi.hoisted(() => ({ pathname: "/apis/rs_reports/authorization" }));

vi.mock("@/server/operator", () => ({
  signedIn: async () => ({
    operator: { can: (scope: ManagementScope) => signedIn.scopes.includes(scope) },
    api: signedIn.api,
  }),
}));
vi.mock("@/server/load", () => ({ find: <T,>(read: Promise<T>) => read, load: <T,>(read: Promise<T>) => read }));
vi.mock("@/server/container", () => ({ modelLanguage: () => new OpenFgaModelLanguage() }));
vi.mock("next/navigation", () => ({
  usePathname: () => address.pathname,
  useRouter: () => ({ replace: () => {} }),
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock("@/app/(console)/apis/[apiId]/authorization/actions", () => ({
  saveAuthorization: async () => IDLE,
  checkModel: async () => [],
  turnOffAuthorization: async () => IDLE,
  deleteAuthorizationStore: async () => IDLE,
  tryDecision: async () => IDLE,
}));

const { default: AuthorizationLayout } = await import("@/app/(console)/apis/[apiId]/authorization/layout");
const { default: ModelPage } = await import("@/app/(console)/apis/[apiId]/authorization/page");
const { default: VersionsPage } = await import("@/app/(console)/apis/[apiId]/authorization/versions/page");
const { VersionContent } = await import("@/app/(console)/apis/[apiId]/authorization/versions/version-dialog");
const { default: RelationshipsPage } = await import("@/app/(console)/apis/[apiId]/authorization/relationships/page");
const { default: DecisionsPage } = await import("@/app/(console)/apis/[apiId]/authorization/decisions/page");
const { subjectNames } = await import("@/app/(console)/apis/[apiId]/authorization/data");
const { AnswerCard } = await import("@/app/(console)/apis/[apiId]/authorization/decisions/decision-panel");
const { default: Loading } = await import("@/app/(console)/apis/[apiId]/authorization/loading");
const { answerSentence, deleteStoreDialog, shortUlid, switchOffDialog } =
  await import("@/app/(console)/apis/[apiId]/authorization/words");

const REPORTS = {
  id: "rs_reports",
  identifier: "https://api.acme.example/reports",
  name: "Reports API",
  permissions: [],
  is_system: false,
  claims: [],
} as unknown as ResourceServer;

const MODEL = new OpenFgaModelLanguage().read(`model
  schema 1.1

type user
type role
  relations
    define member: [user]

type report
  relations
    define owner: [user]
    define viewer: [user, role#member] or owner
`);
if (!MODEL.ok) throw new Error("The test's model does not read.");

const STORE = "01JF3K7Y2N9Q4W6E8R0T5U1I3Q2W8";
const IN_FORCE = "01JF3KZ8V2Q7M4N6P1R3T5W8Q2";
const GRACE = "3f8e2d1c-5b4a-4c9e-8d7f-6a5b4c3d2e1f";
const ANALYST = "rol_S4f9Gh2Jk7Lp3Qa1";

/** A list as Clavia reads it by `ids`: only those asked for, an unknown id left out. */
function byIds<T>(items: readonly T[], id: (item: T) => string) {
  return vi.fn(async (query?: { ids?: readonly string[] }) => {
    const found = items.filter((item) => query?.ids === undefined || query.ids.includes(id(item)));

    return { items: found, total: found.length, page: 1, per_page: 100 };
  });
}

const PEOPLE = [{ id: GRACE, email: "grace@acme.example", name: "Grace Hopper" }];
const ROLES = [{ id: ANALYST, name: "Reports analyst" }];

const AUTHORIZATION: ResourceServerAuthorization = {
  enabled: true,
  store_id: STORE,
  model_id: IN_FORCE,
  model: MODEL.model,
  clients: ["reports-backend"],
  denial_reasons: false,
};

let authorization: ResourceServerAuthorization | null = AUTHORIZATION;
const params = Promise.resolve({ apiId: REPORTS.id });
const render = (node: React.ReactNode | Promise<React.ReactNode>) =>
  Promise.resolve(node).then((resolved) => renderWhole(resolved));

beforeEach(() => {
  authorization = AUTHORIZATION;
  address.pathname = "/apis/rs_reports/authorization";
  signedIn.scopes = [
    "read:resource_servers",
    "update:resource_servers",
    "read:relationships",
    "read:clients",
    "read:users",
    "read:roles",
  ];
  signedIn.api = {
    resourceServers: { get: async () => REPORTS },
    authorization: {
      get: async () => {
        if (authorization === null) throw new ManagementError("not_found", "Not found.");
        return authorization;
      },
      models: async () => ({
        items: [
          { id: IN_FORCE, created_at: "2026-12-14T08:40:00Z", in_force: true, model: MODEL.model },
          { id: "01JE9XB4C6D8F0G2H4J6K8M0N1", created_at: "2026-12-02T10:00:00Z", in_force: false, model: MODEL.model },
        ],
      }),
      relationships: async () => ({
        items: [
          {
            resource: { type: "report", id: "q4-revenue" },
            relation: "owner",
            subject: { type: "user", id: GRACE },
          },
          {
            resource: { type: "report", id: "q4-revenue" },
            relation: "viewer",
            subject: { type: "role", id: ANALYST, relation: "member" },
          },
        ],
      }),
    },
    clients: {
      list: async () => ({
        items: [
          {
            client_id: "reports-backend",
            name: "Reports back end",
            is_first_party: true,
            client_type: "confidential",
            grant_types: ["client_credentials"],
          },
        ],
        total: 1,
        page: 1,
        per_page: 100,
      }),
    },
    users: { list: byIds(PEOPLE, (user) => user.id) },
    roles: { list: byIds(ROLES, (role) => role.id) },
  };
});

describe("the views of an API's authorization", () => {
  it("are one segmented choice, the open view marked, with On and the store beside it", async () => {
    address.pathname = "/apis/rs_reports/authorization/versions";
    const markup = await render(AuthorizationLayout({ params, children: <p>view</p> }));

    expect(markup).toContain('<nav class="cl-segmented cl-views" aria-label="Fine-grained authorization">');
    expect(markup).toMatch(/<a aria-current="page" href="\/apis\/rs_reports\/authorization\/versions">Versions<\/a>/);
    expect(markup).toMatch(/<a href="\/apis\/rs_reports\/authorization">Model<\/a>/);
    expect(markup).toContain(">Try a decision<");
    expect(markup).toContain("cl-chip-in-place");
    expect(markup).toMatch(/>On</);
    expect(markup).toContain(shortUlid(STORE));
    expect(markup).not.toContain('class="cl-tabs" aria-label="Authorization"');
  });

  it("say Off and no more when authorization was never switched on: the view says there is no store (#243)", async () => {
    authorization = null;
    const markup = await render(AuthorizationLayout({ params, children: null }));

    expect(markup).toMatch(/>Off</);
    expect(markup).not.toContain("No store yet");
    expect(markup).not.toContain("the store&#x27;s ID");
  });

  it("are not offered on a system API", async () => {
    signedIn.api = { ...signedIn.api, resourceServers: { get: async () => ({ ...REPORTS, is_system: true }) } };
    const markup = await render(AuthorizationLayout({ params, children: <p>view</p> }));

    expect(markup).toContain("A system API takes no fine-grained authorization");
    expect(markup).not.toContain("view");
  });

  it("wait in a Clavia card", async () => {
    const markup = await render(<Loading />);

    expect(markup).toContain('class="cl-card"');
    expect(markup).toContain("cl-skeleton cl-skeleton-editor");
  });
});

describe("the Model view", () => {
  it("edits the model in force, named for assistive technology, and saves it into force", async () => {
    const markup = await render(ModelPage({ params }));

    expect(markup).toContain('aria-label="Model, in OpenFGA\'s language"');
    expect(markup).toContain("define viewer: [user, role#member] or owner");
    expect(markup).toContain("OpenFGA schema 1.1. Checked as you type; a refused model is not saved.");
    expect(markup).toContain(">Save and put in force<");
    expect(markup).toContain("Reports back end");
    expect(markup).toContain('<input type="checkbox" name="clients" checked="" value="reports-backend"/>');
    expect(markup).toContain("Say why a decision is a denial");
  });

  it("offers switching off and deleting the store, each through its confirmation", async () => {
    const markup = await render(ModelPage({ params }));

    expect(markup).toContain("Switch off or delete");
    expect(markup).toMatch(/<button[^>]*aria-haspopup="dialog"[^>]*>Switch off…<\/button>/);
    expect(markup).toMatch(
      /<button[^>]*cl-btn-danger-outline[^>]*aria-haspopup="dialog"[^>]*>Delete the store…<\/button>/,
    );
  });

  it("switched off, offers only deleting the store, and saving switches it on", async () => {
    authorization = { ...AUTHORIZATION, enabled: false };
    const markup = await render(ModelPage({ params }));

    expect(markup).toContain(">Save and switch on<");
    expect(markup).not.toContain("Switch off…");
    expect(markup).toContain("Delete the store…");
  });

  it("starts a new API from a starter model, with nothing to switch off or delete", async () => {
    authorization = null;
    const markup = await render(ModelPage({ params }));

    expect(markup).toContain("type document");
    expect(markup).toContain(">Save and switch on<");
    expect(markup).not.toContain("Delete the store…");
  });

  it("is read only without update:resource_servers, and says so", async () => {
    signedIn.scopes = ["read:resource_servers"];
    const markup = await render(ModelPage({ params }));

    expect(markup).toContain("update:resource_servers");
    expect(markup).toContain("readOnly");
    expect(markup).not.toContain("Save and put in force");
    expect(markup).not.toContain("Delete the store…");
  });
});

describe("the confirmations", () => {
  const actions = { open: true, onConfirm: () => {}, onCancel: () => {} };

  it("switching off says every decision is refused, and what is kept; it can be undone", async () => {
    const markup = await render(<ConsequenceDialog {...actions} {...switchOffDialog("Reports API")} />);

    expect(markup).toContain("Switch off authorization for Reports API?");
    expect(markup).toContain("Every decision the API's applications ask for is refused");
    expect(markup).toContain("The store, every version of the model, and every relationship the API wrote.");
    expect(markup).not.toContain("Cannot be undone");
    expect(markup).not.toContain("to confirm");
  });

  it("deleting the store cannot be undone, and waits for the API's name", async () => {
    const markup = await render(<ConsequenceDialog {...actions} {...deleteStoreDialog("Reports API")} />);

    expect(markup).toContain("Cannot be undone");
    expect(markup).toContain("Delete the store of Reports API?");
    expect(markup).toContain("Every relationship the API wrote is deleted.");
    expect(markup).toMatch(/Type <span class="cl-word">Reports API<\/span> to confirm/);
    expect(markup).toMatch(/<button type="button" class="cl-btn cl-btn-danger" disabled="">Delete the store<\/button>/);
  });
});

describe("the Versions view", () => {
  it("lists every version, newest first, the one in force marked, each opened by Show", async () => {
    const markup = await render(VersionsPage({ params, searchParams: Promise.resolve({}) }));

    expect(markup).toContain("Versions of the model");
    expect(markup).toContain(IN_FORCE);
    expect(markup).toContain(">In force<");
    expect(markup.match(/>Show</g)).toHaveLength(2);
    expect(markup).toContain(`aria-label="Show version ${IN_FORCE}"`);
    expect(markup).toContain("2 on this page, the last");
  });

  it("shows a version's model numbered and coloured as the editor colours it", async () => {
    const markup = await render(
      <VersionContent titleId="t" id={IN_FORCE} text={"model\n  schema 1.1\n"} inForce onClose={() => {}} />,
    );

    expect(markup).toContain(`Version ${IN_FORCE}`);
    expect(markup).toContain('<span class="cl-code-number" aria-hidden="true">2</span>');
    expect(markup).toContain('<span class="cl-code-keyword">schema</span>');
    expect(markup).toContain('<span class="cl-code-version">1.1</span>');
  });

  it("says why there is nothing, when the engine has nothing for the API", async () => {
    signedIn.api = {
      ...signedIn.api,
      authorization: {
        models: async () => {
          throw new ManagementError("conflict", "No decision engine.");
        },
      },
    };

    expect(await render(VersionsPage({ params, searchParams: Promise.resolve({}) }))).toContain("No decision engine");
  });
});

describe("the Relationships view", () => {
  const relationships = (object: string) =>
    render(RelationshipsPage({ params, searchParams: Promise.resolve({ object }) }));

  it("names the people and roles a relationship names, each opening its page, the notation under it", async () => {
    const markup = await relationships("report:q4-revenue");

    expect(markup).toContain(`<a href="/users/${GRACE}">Grace Hopper</a>`);
    expect(markup).toContain(`<span class="cl-sub cl-mono">user:${GRACE}</span>`);
    expect(markup).toContain(`<a href="/roles/${ANALYST}">Reports analyst</a>`);
    expect(markup).toContain(`role:${ANALYST}#member`);
  });

  it("reads each kind's names once, by its ids, and shows an id Clavia leaves out as written", async () => {
    const ALAN = "0ce5e83d-dc05-4a31-a869-4eba42aaab18";
    const users = byIds(PEOPLE, (user) => user.id);
    const clients = byIds([{ client_id: "reports-backend", name: "Reports back end" }], (client) => client.client_id);
    const roles = byIds(ROLES, (role) => role.id);
    const subjects = [
      { type: "user", id: GRACE },
      { type: "user", id: ALAN },
      { type: "user", id: "*" },
      { type: "user", id: "not-a-uuid" },
      { type: "client", id: "reports-backend" },
      { type: "role", id: ANALYST, relation: "member" },
    ];
    signedIn.api = {
      ...signedIn.api,
      users: { list: users },
      clients: { list: clients },
      roles: { list: roles },
      authorization: {
        ...(signedIn.api.authorization as object),
        relationships: async () => ({
          items: [...subjects, { type: "user", id: GRACE }].map((subject, index) => ({
            resource: { type: "report", id: "q4-revenue" },
            relation: index === subjects.length ? "owner" : "viewer",
            subject,
          })),
        }),
      },
    };

    const markup = await relationships("report:q4-revenue");

    expect(users).toHaveBeenCalledTimes(1);
    expect(users).toHaveBeenCalledWith({ ids: [GRACE, ALAN], perPage: 100 });
    expect(clients).toHaveBeenCalledTimes(1);
    expect(clients).toHaveBeenCalledWith({ ids: ["reports-backend"], perPage: 100 });
    expect(roles).toHaveBeenCalledTimes(1);
    expect(roles).toHaveBeenCalledWith({ ids: [ANALYST], perPage: 100 });
    expect(markup.match(/>Grace Hopper</g)).toHaveLength(2);
    expect(markup).toContain('<a href="/applications/reports-backend">Reports back end</a>');
    expect(markup).toContain(`<a class="cl-mono" href="/users/${ALAN}">user:${ALAN}</a>`);
    expect(markup).toContain('<a class="cl-mono" href="/users/not-a-uuid">user:not-a-uuid</a>');
    expect(markup).toContain('<span class="cl-mono">user:*</span>');
  });

  it("shows the notation alone where the operator may not read the subject, and reads nothing for it", async () => {
    signedIn.scopes = ["read:resource_servers", "read:relationships"];
    const users = vi.fn();
    const roles = vi.fn();
    signedIn.api = { ...signedIn.api, users: { list: users }, roles: { list: roles } };
    const markup = await relationships("report:q4-revenue");

    expect(markup).not.toContain("Grace Hopper");
    expect(markup).toContain(`<a class="cl-mono" href="/users/${GRACE}">user:${GRACE}</a>`);
    expect(users).not.toHaveBeenCalled();
    expect(roles).not.toHaveBeenCalled();
  });

  it("shows one kind by its ids where Clavia refuses its read, and names the others", async () => {
    signedIn.api = {
      ...signedIn.api,
      roles: {
        list: async () => {
          throw new ManagementError("forbidden", "Your roles do not grant read:roles.");
        },
      },
    };
    const markup = await relationships("report:q4-revenue");

    expect(markup).toContain(`<a href="/users/${GRACE}">Grace Hopper</a>`);
    expect(markup).toContain(`<a class="cl-mono" href="/roles/${ANALYST}">role:${ANALYST}#member</a>`);
  });

  it("reads a kind in parts of a hundred ids at most", async () => {
    const ids = Array.from({ length: 150 }, (_, index) => `client-${index}`);
    const clients = byIds(
      ids.map((client_id) => ({ client_id, name: `Application ${client_id}` })),
      (client) => client.client_id,
    );
    signedIn.api = { ...signedIn.api, clients: { list: clients } };

    const names = await subjectNames(ids.map((id) => ({ type: "client", id })));

    expect(clients.mock.calls.map(([query]) => query?.ids?.length)).toEqual([100, 50]);
    expect(names.size).toBe(150);
    expect(names.get("client:client-149")).toBe("Application client-149");
  });

  it("reaches nothing for a subject type named after an object's own properties: it is shown by its id", async () => {
    const list = vi.fn(async () => ({ items: [{ id: "x", client_id: "x", name: "Somebody" }], total: 1 }));
    signedIn.api = {
      ...signedIn.api,
      users: { list },
      clients: { list },
      roles: { list },
      authorization: {
        ...(signedIn.api.authorization as object),
        relationships: async () => ({
          items: ["constructor", "__proto__", "toString", "hasOwnProperty"].map((type) => ({
            resource: { type: "report", id: "q4-revenue" },
            relation: "viewer",
            subject: { type, id: "x" },
          })),
        }),
      },
    };

    const names = await subjectNames([
      { type: "constructor", id: "x" },
      { type: "__proto__", id: "x" },
      { type: "toString", id: "x" },
      { type: "hasOwnProperty", id: "x" },
    ]);
    const markup = await relationships("report:q4-revenue");

    expect(list).not.toHaveBeenCalled();
    expect(names.size).toBe(0);
    expect(markup).toContain('<span class="cl-mono">constructor:x</span>');
    expect(markup).toContain('<span class="cl-mono">__proto__:x</span>');
    expect(markup).not.toContain("Somebody");
  });

  it("keeps a name only when Clavia gave text, for an id that was asked for", async () => {
    const STRANGER = "0ce5e83d-dc05-4a31-a869-4eba42aaab18";
    signedIn.api = {
      ...signedIn.api,
      users: {
        list: async () => ({
          items: [...PEOPLE, { id: STRANGER, email: "stranger@acme.example", name: "Not asked for" }],
          total: 2,
        }),
      },
      roles: { list: async () => ({ items: [{ id: ANALYST, name: { not: "text" } }], total: 1 }) },
    };

    const names = await subjectNames([
      { type: "user", id: GRACE },
      { type: "role", id: ANALYST },
    ]);

    expect([...names]).toEqual([[`user:${GRACE}`, "Grace Hopper"]]);
  });

  it("asks for an object, and refuses one of no type of the API's", async () => {
    expect(await relationships("")).toContain("Name an object");
    expect(await relationships("invoice:1")).toContain("invoice is not one of the API's types");
  });

  it("is not shown without read:relationships", async () => {
    signedIn.scopes = ["read:resource_servers"];

    expect(await relationships("report:q4-revenue")).toContain("read:relationships");
  });
});

describe("the Try a decision view", () => {
  it("asks who, which object, which relation, and a context, as the API would", async () => {
    const markup = await render(DecisionsPage({ params }));

    expect(markup).toContain(">Question<");
    expect(markup).toContain("Email or ID");
    expect(markup).toMatch(/<option value="report"[^>]*>report<\/option>/);
    expect(markup).toMatch(/<option value="viewer"[^>]*>viewer<\/option>/);
    expect(markup).toContain(">Ask<");
    expect(markup).toContain(">Answer<");
  });

  it("gives the answer as a notice, with the kind of denial and the model version the answer names", async () => {
    const OLDER = "01JE9XB4C6D8F0G2H4J6K8M0N1";
    const denied = await render(
      <AnswerCard
        trial={{
          status: "answered",
          decision: false,
          reason: "no_relation",
          subject: "Alan Turing",
          relation: "viewer",
          resource: "report:q4-revenue",
          modelId: IN_FORCE,
          at: 1,
        }}
      />,
    );

    expect(denied).toContain('class="cl-notice cl-notice-danger"');
    expect(denied).toContain(">Denied<");
    expect(denied).toContain("Alan Turing is not a viewer of report:q4-revenue");
    expect(denied).toContain('<code class="cl-word">no_relation</code>');
    expect(denied).toContain("Model version");
    expect(denied).toContain(shortUlid(IN_FORCE));
    expect(denied).toContain(`title="${IN_FORCE}"`);

    const permitted = await render(
      <AnswerCard
        trial={{
          status: "answered",
          decision: true,
          reason: null,
          subject: "Grace Hopper",
          relation: "owner",
          resource: "report:q4-revenue",
          modelId: OLDER,
          at: 1,
        }}
      />,
    );
    expect(permitted).toContain('class="cl-notice cl-notice-ok"');
    expect(permitted).not.toContain("Reason");
    expect(permitted).toContain(shortUlid(OLDER));

    expect(await render(<AnswerCard trial={IDLE} />)).toContain("shows here");
  });

  it("words a denial with its kind, and a permit", () => {
    const question = { subject: "Alan Turing", relation: "viewer", resource: "report:q4-revenue" };

    expect(answerSentence({ ...question, decision: false, reason: "no_relation" })).toBe(
      "Alan Turing is not a viewer of report:q4-revenue: no relationship grants it, directly or through another relation.",
    );
    expect(answerSentence({ ...question, decision: false, reason: "subject_inactive" })).toMatch(
      /Clavia does not know this person or application/,
    );
    expect(answerSentence({ ...question, decision: false, reason: null })).toMatch(/gave no reason\.$/);
    expect(answerSentence({ ...question, decision: true, reason: null })).toMatch(/is a viewer of report:q4-revenue/);
  });
});

describe("shortUlid", () => {
  it("keeps a ULID's ends", () => {
    expect(shortUlid(IN_FORCE)).toBe("01JF3K…W8Q2");
    expect(shortUlid("short")).toBe("short");
  });
});

// The model as Clavia keeps it is OpenFGA's JSON: the views read its types from it.
void (MODEL.model satisfies AuthorizationModel);
