import type { CurrentSession } from "@clavia-auth/core";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ManagementError } from "@/core/management/errors";
import type { InitialAccessTokensApi } from "@/core/management/management-api";
import type { IssuedInitialAccessToken } from "@/core/management/schemas";
import { Operator } from "@/core/operator";

const navigation = vi.hoisted(() => ({ refreshed: 0 }));
const context = vi.hoisted(() => ({ initialAccessTokens: {} as Partial<InitialAccessTokensApi> }));

vi.mock("next/navigation", () => ({ redirect: () => {}, unstable_rethrow: () => {} }));
vi.mock("next/cache", () => ({
  refresh: () => {
    navigation.refreshed++;
  },
}));
vi.mock("@/server/operator", () => ({
  signedIn: async () => ({
    operator: Operator.of({
      person: { sub: "operator-1", name: null, email: null, email_verified: null, picture: null },
      scopes: ["read:initial_access_tokens", "create:initial_access_tokens", "delete:initial_access_tokens"],
      data: null,
    } satisfies CurrentSession),
    api: context,
    signedInAt: 0,
    amr: [],
  }),
  stepUp: async () => {},
}));

const { issueInitialAccessToken, revokeInitialAccessToken } = await import("@/app/(console)/self-registration/actions");

const IDLE = { status: "idle" } as const;
const TOKEN_ID = "5d0e3c1a-7b2f-4e9d-8a6c-0f1e2d3cb81f";

function form(values: Record<string, string>): FormData {
  const data = new FormData();
  for (const [name, value] of Object.entries(values)) data.set(name, value);

  return data;
}

const issued: IssuedInitialAccessToken = {
  id: TOKEN_ID,
  description: "Partner portal — Q1",
  created_at: "2026-12-14T12:00:00Z",
  expires_at: "2027-01-13T12:00:00Z",
  max_uses: 10,
  uses: 0,
  state: "active",
  revoked_at: null,
  token: "not-a-real-token-5d0eQ2m7Xv9KpL3wR8tY1nB4cF6hJ0s",
};

beforeEach(() => {
  navigation.refreshed = 0;
  context.initialAccessTokens = {};
});

describe("issuing an access token", () => {
  it("sends what was asked, and hands the token and what goes with it to the dialog once", async () => {
    const issue = vi.fn(async () => issued);
    context.initialAccessTokens = { issue };

    const state = await issueInitialAccessToken(
      IDLE,
      form({ description: "  Partner portal — Q1 ", max_uses: "10", expires_in: "2592000" }),
    );

    expect(issue).toHaveBeenCalledWith({ description: "Partner portal — Q1", max_uses: 10, expires_in: 2_592_000 });
    expect(state).toMatchObject({
      status: "success",
      message: "Issued “Partner portal — Q1”.",
      issued: {
        token: issued.token,
        description: "Partner portal — Q1",
        maxUses: 10,
        expiresAt: "2027-01-13T12:00:00Z",
      },
    });
    expect(navigation.refreshed).toBe(1);
  });

  it("refuses a duration the form does not offer, and too many registrations, before Clavia sees them", async () => {
    const issue = vi.fn(async () => issued);
    context.initialAccessTokens = { issue };

    const odd = await issueInitialAccessToken(IDLE, form({ description: "x", max_uses: "1", expires_in: "42" }));
    const many = await issueInitialAccessToken(IDLE, form({ description: "x", max_uses: "1001", expires_in: "3600" }));

    expect(odd).toMatchObject({ status: "error", fields: { expires_in: "Pick one of the durations." } });
    expect(many).toMatchObject({ status: "error", fields: { max_uses: "At most 1000." } });
    expect(issue).not.toHaveBeenCalled();
  });

  it("hands out no token when Clavia refuses", async () => {
    context.initialAccessTokens = {
      issue: async () => {
        throw new ManagementError("forbidden", "Forbidden.", [], "create:initial_access_tokens");
      },
    };

    const state = await issueInitialAccessToken(IDLE, form({ description: "x", max_uses: "1", expires_in: "3600" }));

    expect(state.status).toBe("error");
    expect(state.issued).toBeUndefined();
  });
});

describe("revoking an access token", () => {
  it("revokes the token named, and says what it stops", async () => {
    const revoke = vi.fn(async () => {});
    context.initialAccessTokens = { revoke };

    const state = await revokeInitialAccessToken(TOKEN_ID);

    expect(revoke).toHaveBeenCalledWith(TOKEN_ID);
    expect(state).toMatchObject({ status: "success", message: "Token revoked. It registers nothing more." });
    expect(navigation.refreshed).toBe(1);
  });
});
