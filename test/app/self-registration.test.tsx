import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { IssuedTokenDialog } from "@/app/(console)/self-registration/issue-token-dialog";
import SelfRegistrationPage from "@/app/(console)/self-registration/page";
import { TokensList } from "@/app/(console)/self-registration/tokens-list";
import { StateFilter } from "@/app/(console)/self-registration/state-filter";
import {
  registrationsUsed,
  revokeTokenDialog,
  stateFrom,
  tokenExpiry,
  unusedRegistrations,
  whoMayRegister,
} from "@/app/(console)/self-registration/words";
import { ConsequenceDialog } from "@/components/clavia";
import type {
  ClientRegistrationPolicy,
  InitialAccessToken,
  InitialAccessTokenState,
  ManagementScope,
  Page,
} from "@/core/management/schemas";

import { buttonsNamed, settledMarkup } from "../support/settled";

const signedIn = vi.hoisted(() => ({ scopes: [] as ManagementScope[], api: {} as Record<string, unknown> }));
const published = vi.hoisted(() => ({ metadata: null as Record<string, unknown> | null }));

vi.mock("@/server/operator", () => ({
  signedIn: async () => ({
    operator: { can: (scope: ManagementScope) => signedIn.scopes.includes(scope) },
    api: signedIn.api,
  }),
}));
vi.mock("@/server/load", () => ({ load: <T,>(read: Promise<T>) => read }));
vi.mock("@/server/discovery", () => ({ discovery: async () => published.metadata }));
vi.mock("next/navigation", () => ({
  usePathname: () => "/self-registration",
  useRouter: () => ({ replace: () => {} }),
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock("@/app/(console)/self-registration/actions", () => ({
  issueInitialAccessToken: async () => ({ status: "idle" }),
  revokeInitialAccessToken: async () => ({ status: "idle" }),
}));

const ENDPOINT = "https://auth.acme.example/oauth2/register";

function token(changes: Partial<InitialAccessToken>): InitialAccessToken {
  return {
    id: "5d0e3c1a-7b2f-4e9d-8a6c-0f1e2d3cb81f",
    description: "Partner portal — Q1",
    created_at: "2026-12-01T09:00:00Z",
    expires_at: "2026-12-26T09:00:00Z",
    max_uses: 10,
    uses: 3,
    state: "active",
    revoked_at: null,
    ...changes,
  };
}

const ACTIVE = token({});
const USED_UP = token({
  id: "92aa07c3-0000-4000-8000-000000000001",
  description: "Expense Scanner",
  state: "used_up",
  uses: 1,
  max_uses: 1,
});
const EXPIRED = token({
  id: "1f7be4d2-0000-4000-8000-000000000002",
  description: "Hackathon",
  state: "expired",
  uses: 14,
  max_uses: 50,
  expires_at: "2026-11-02T09:00:00Z",
});

const page = (items: InitialAccessToken[], total = items.length): Page<InitialAccessToken> => ({
  items,
  total,
  page: 1,
  per_page: 25,
});

const html = async (element: React.ReactElement | Promise<React.ReactElement>) =>
  renderToStaticMarkup(await element)
    .replaceAll("&#x27;", "'")
    .replaceAll("&quot;", '"');

const searchParams = (values: { q?: string; page?: string; state?: string } = {}) => Promise.resolve(values);

const POLICY: ClientRegistrationPolicy = {
  mode: "token",
  unused_lifetime_days: 30,
  open_unused_lifetime_days: 1,
  open_idle_lifetime_days: 45,
};
let policy: ClientRegistrationPolicy;
let asked: { state?: InitialAccessTokenState }[];

beforeEach(() => {
  policy = POLICY;
  asked = [];
  signedIn.scopes = [
    "read:initial_access_tokens",
    "create:initial_access_tokens",
    "delete:initial_access_tokens",
    "read:clients",
  ];
  signedIn.api = {
    clients: { list: async () => ({ items: [], total: 4, page: 1, per_page: 1 }) },
    initialAccessTokens: {
      policy: async () => policy,
      list: async (query: { state?: InitialAccessTokenState }) => {
        asked.push(query);
        return page([ACTIVE, USED_UP, EXPIRED]);
      },
    },
  };
  published.metadata = { registration_endpoint: ENDPOINT };
});

describe("the Self-registration page", () => {
  it("says how registration is open as the server is set, with the endpoint Clavia publishes and the unvetted applications", async () => {
    const markup = await html(SelfRegistrationPage({ searchParams: searchParams() }));

    expect(markup).toContain('<h1 class="cl-head-title">Self-registration</h1>');
    expect(markup).toContain("Issue access token…");
    expect(markup).toContain("How registration is open");
    expect(markup).toContain(ENDPOINT);
    expect(markup).toContain("Only holders of an access token issued here.");
    expect(markup).toContain('href="/applications?registration=open"');
    expect(markup).toContain("4 registered with no token");
    expect(markup).toContain('<code class="cl-word">CLAVIA_CLIENT_REGISTRATION</code>');
    expect(markup).toContain("what they register is unvetted");
    expect(markup).toContain("Search by description");
    expect(markup).toContain('aria-label="State"');
  });

  it("says how long unused registrations are kept, as the server is set", async () => {
    policy = { ...POLICY, unused_lifetime_days: 14, open_unused_lifetime_days: 2, open_idle_lifetime_days: 60 };

    const markup = await html(SelfRegistrationPage({ searchParams: searchParams() }));

    expect(markup).toContain(
      "Deleted when never used: after 14 days, or 2 days if unvetted. An unvetted application issued no token for 60 days is deleted too.",
    );
    expect(markup).not.toContain("unless the server says otherwise");
  });

  it("says anyone may register when the server is set to open", async () => {
    policy = { ...POLICY, mode: "open" };

    expect(await html(SelfRegistrationPage({ searchParams: searchParams() }))).toContain(
      "Anyone. Holders of an access token issued here register as usual; anyone else registers unvetted.",
    );
  });

  it("says registration is off, and that no endpoint is published, when the server is set so", async () => {
    policy = { ...POLICY, mode: "off" };
    published.metadata = { issuer: "https://auth.acme.example" };

    const markup = await html(SelfRegistrationPage({ searchParams: searchParams() }));

    expect(markup).toContain("None: Clavia publishes none while registration is off.");
    expect(markup).toContain("Nobody: registration is off on the server");
  });

  it("says where the endpoint is cannot be told when discovery cannot be read, yet how registration is open can", async () => {
    published.metadata = null;

    const markup = await html(SelfRegistrationPage({ searchParams: searchParams() }));

    expect(markup).toContain("Unknown: Clavia's discovery document could not be read.");
    expect(markup).toContain("Only holders of an access token issued here.");
  });

  it("lists the tokens in the state the address asks for, and ignores a state Clavia does not have", async () => {
    await settledMarkup(SelfRegistrationPage({ searchParams: searchParams({ state: "used_up" }) }));
    await settledMarkup(SelfRegistrationPage({ searchParams: searchParams({ state: "lost" }) }));

    expect(asked.map((query) => query.state)).toEqual(["used_up", undefined]);
  });

  it("leaves out the unvetted count without read:clients, and the issue button without its scope", async () => {
    signedIn.scopes = ["read:initial_access_tokens"];

    const markup = await html(SelfRegistrationPage({ searchParams: searchParams() }));

    expect(markup).not.toContain("Unvetted applications");
    expect(markup).not.toContain("Issue access token…");
  });

  it("names the scope it needs", async () => {
    signedIn.scopes = [];

    expect(await html(SelfRegistrationPage({ searchParams: searchParams() }))).toContain("read:initial_access_tokens");
  });
});

describe("the access tokens", () => {
  const list = (tokens: Page<InitialAccessToken>, changes: Partial<Parameters<typeof TokensList>[0]> = {}) =>
    html(<TokensList tokens={tokens} search={undefined} state={undefined} canIssue canRevoke {...changes} />);

  it("lists each with its ID, state, registrations used and expiry, and Revoke… for an active one", async () => {
    const markup = await list(page([ACTIVE, USED_UP, EXPIRED]));

    expect(markup).toContain("5d0e3c1a…");
    expect(markup).toContain('title="5d0e3c1a-7b2f-4e9d-8a6c-0f1e2d3cb81f"');
    expect(markup).toContain("Active");
    expect(markup).toContain("Used up");
    expect(markup).toContain("Expired");
    expect(markup).toContain("3 of 10");
    expect(markup).toContain("14 of 50");
    expect(markup).toContain("26 December 2026");
    expect(markup).toContain("2 November 2026");
    expect(markup).toContain('aria-label="Revoke Partner portal — Q1"');
    expect(markup).not.toContain('aria-label="Revoke Hackathon"');
    expect(markup).toContain("1–3 of 3");
  });

  it("offers no Revoke… without its scope", async () => {
    expect(await list(page([ACTIVE]), { canRevoke: false })).not.toContain("Revoke…");
  });

  it("says none was issued, with what to do or the scope it takes", async () => {
    const empty = await list(page([]));
    expect(empty).toContain("No access token issued");
    expect(empty).toContain("Issue the first to let a partner's software register itself");

    const readOnly = await list(page([]), { canIssue: false });
    expect(readOnly).toContain('<code class="cl-word">create:initial_access_tokens</code>');
  });

  it("offers Issue access token… once when none was issued: the head's button, never the empty list's too", async () => {
    signedIn.api = { ...signedIn.api, initialAccessTokens: { policy: async () => policy, list: async () => page([]) } };

    const markup = await settledMarkup(SelfRegistrationPage({ searchParams: searchParams() }));

    expect(markup).toContain("No access token issued");
    expect(buttonsNamed(markup, "Issue access token…")).toBe(1);
  });

  it("says when nothing matches the search, with the way back that keeps the state", async () => {
    const markup = await list(page([]), { search: "acme" });

    expect(markup).toContain("No match");
    expect(markup).toContain("No token's description contains “acme”.");
    expect(markup).toContain('href="/self-registration"');
    expect(await list(page([]), { search: "acme", state: "expired" })).toContain(
      'href="/self-registration?state=expired"',
    );
  });

  it("says when no token is in the state chosen, with the way back to any state", async () => {
    const markup = await list(page([]), { state: "revoked" });

    expect(markup).toContain("None in that state");
    expect(markup).toContain("No access token is revoked.");
    expect(markup).toContain("Show any state");
    expect(markup).not.toContain("Issue the first");
  });

  it("keeps the state across pages", async () => {
    const markup = await list({ ...page([ACTIVE], 60), per_page: 25 }, { state: "active" });

    expect(markup).toContain('href="/self-registration?state=active&amp;page=2"');
  });

  it("offers any state, then each state a token can be in", async () => {
    const markup = await html(<StateFilter />);

    expect(markup).toContain('aria-label="State"');
    expect(markup.match(/<option value="[^"]*"[^>]*>[^<]+<\/option>/g)).toEqual([
      '<option value="" selected="">Any state</option>',
      '<option value="active">Active</option>',
      '<option value="used_up">Used up</option>',
      '<option value="expired">Expired</option>',
      '<option value="revoked">Revoked</option>',
    ]);
  });
});

describe("the tokens in words", () => {
  it("counts registrations, and gives an expiry only where it still matters", () => {
    expect(registrationsUsed(ACTIVE)).toBe("3 of 10");
    expect(tokenExpiry(ACTIVE)).toBe("26 December 2026");
    expect(tokenExpiry(USED_UP)).toBeNull();
    expect(tokenExpiry(token({ state: "revoked" }))).toBeNull();
  });

  it("says who may register for each of the server's modes", () => {
    expect(whoMayRegister("off")).toMatch(/^Nobody/);
    expect(whoMayRegister("token")).toBe("Only holders of an access token issued here.");
    expect(whoMayRegister("open")).toContain("anyone else registers unvetted");
  });

  it("says how long unused registrations are kept, a single day in the singular", () => {
    expect(unusedRegistrations(POLICY)).toBe(
      "Deleted when never used: after 30 days, or 1 day if unvetted. An unvetted application issued no token for 45 days is deleted too.",
    );
  });

  it("reads a state from the address only when Clavia has it", () => {
    expect(stateFrom("used_up")).toBe("used_up");
    expect(stateFrom("Active")).toBeUndefined();
    expect(stateFrom(undefined)).toBeUndefined();
  });
});

describe("the dialogs", () => {
  it("revoking cannot be undone, keeps what the token registered, and asks for its description", async () => {
    const markup = await html(
      <ConsequenceDialog
        open
        onConfirm={() => {}}
        onCancel={() => {}}
        {...revokeTokenDialog({ description: "Partner portal — Q1", uses: 3 })}
      />,
    );

    expect(markup).toContain("Cannot be undone");
    expect(markup).toContain("Revoke “Partner portal — Q1”?");
    expect(markup).toContain("Registrations with this token, at once.");
    expect(markup).toContain("The 3 applications it registered, and the other tokens.");
    expect(markup).toMatch(/Type <span class="cl-word">Partner portal — Q1<\/span> to confirm/);
    expect(revokeTokenDialog({ description: "x", uses: 0 }).keeps).toBe("The other tokens.");
  });

  it("shows a token issued once, with how many it registers, until when, and where", async () => {
    const markup = await html(
      <IssuedTokenDialog
        issued={{
          token: "not-a-real-token-5d0eQ2m7Xv9KpL3wR8tY1nB4cF6hJ0s",
          description: "Partner portal — Q1",
          maxUses: 10,
          expiresAt: "2027-01-12T09:00:00Z",
        }}
        endpoint={ENDPOINT}
        onDone={() => {}}
      />,
    );

    expect(markup).toContain("Token issued for Partner portal — Q1");
    expect(markup).toContain("It registers up to 10 applications until 12 January 2027.");
    expect(markup).toContain("Store the token now");
    expect(markup).toContain(ENDPOINT);
    expect(markup).toContain("Clavia keeps only a hash");
    expect(markup).not.toContain("not-a-real-token-5d0eQ2m7Xv9KpL3wR8tY1nB4cF6hJ0s");
  });
});
