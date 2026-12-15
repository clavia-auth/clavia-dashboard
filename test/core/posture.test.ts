import { describe, expect, it } from "vitest";

import {
  operatorLines,
  passwordScreeningLines,
  pkceLines,
  postureSummary,
  provisioningLines,
  signingKeyLines,
  sortedLines,
  webhookLines,
  webhookName,
} from "@/core/posture";

const NOW = Date.parse("2026-12-13T12:00:00Z");
const DAY = 86_400_000;
const at = (offset: number) => new Date(NOW + offset).toISOString();

const token = (changes: Record<string, unknown> = {}) => ({
  id: "t1",
  connection: "acme-workforce",
  description: "Okta",
  state: "active" as const,
  expiring_soon: false,
  expires_at: at(200 * DAY),
  ...changes,
});

const webhook = (changes: Record<string, unknown> = {}) => ({
  id: "w1",
  description: "SIEM export",
  url: "https://siem.acme.example/hooks",
  is_enabled: true,
  disabled_reason: null,
  failing_since: null,
  ...changes,
});

describe("the provisioning tokens' posture", () => {
  it("asks for a new token before one Clavia flags as expiring runs out, the soonest first", () => {
    const lines = provisioningLines(
      [
        token({ id: "late", description: "Entra", expiring_soon: true, expires_at: at(20 * DAY) }),
        token({ id: "soon", expiring_soon: true, expires_at: at(9 * DAY - 1000) }),
      ],
      NOW,
    );

    expect(lines.map((line) => line.key)).toEqual(["provisioning:soon", "provisioning:late"]);
    expect(lines[0]).toMatchObject({
      state: "attention",
      title: "The provisioning token “Okta” for acme-workforce expires in 9 days",
      action: { label: "Issue a new token", href: "/connections/acme-workforce/provisioning" },
    });
    expect(lines[0]?.body).toContain("On 22 December 2026 the directory holding it can no longer create");
  });

  it("says the tokens are good for a month when none is expiring, and nothing when none is active", () => {
    expect(provisioningLines([token(), token({ id: "t2" })], NOW)).toEqual([
      expect.objectContaining({ state: "in-place", body: "The 2 directories' tokens are good for more than a month." }),
    ]);
    expect(provisioningLines([token({ state: "revoked", expiring_soon: true })], NOW)).toEqual([]);
    expect(provisioningLines([], NOW)).toEqual([]);
  });
});

describe("the webhooks' posture", () => {
  it("names a failing webhook, for how long, and leads to its deliveries", () => {
    const [line] = webhookLines([webhook({ failing_since: at(-3 * 3600 * 1000) })], NOW);

    expect(line).toMatchObject({
      state: "attention",
      title: "The webhook “SIEM export” has been failing for 3 hours",
      action: { label: "See deliveries", href: "/webhooks/w1/deliveries" },
    });
  });

  it("names one Clavia switched off, and not one an operator did", () => {
    const lines = webhookLines(
      [
        webhook({ id: "w2", is_enabled: false, disabled_reason: "failing" }),
        webhook({ id: "w3", is_enabled: false, disabled_reason: "operator" }),
      ],
      NOW,
    );

    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatchObject({ title: "Clavia switched off the webhook “SIEM export”", state: "attention" });
  });

  it("says how long ago Clavia switched one off, where Clavia says (issue 253)", () => {
    const off = { id: "w2", is_enabled: false, disabled_reason: "failing" } as const;
    const twoDaysAgo = new Date(NOW - 2 * DAY).toISOString();

    expect(webhookLines([webhook({ ...off, disabled_at: twoDaysAgo })], NOW)[0]?.title).toMatch(
      /^Clavia switched off the webhook “SIEM export” .+ ago$/,
    );
    expect(webhookLines([webhook({ ...off, disabled_at: null })], NOW)[0]?.title).toBe(
      "Clavia switched off the webhook “SIEM export”",
    );
  });

  it("says every webhook delivers when none fails, and nothing when there is none", () => {
    expect(webhookLines([webhook()], NOW)).toEqual([expect.objectContaining({ title: "Every webhook delivers" })]);
    expect(webhookLines([], NOW)).toEqual([]);
  });

  it("names a webhook by its receiver's host when it has no description", () => {
    expect(webhookName({ description: " ", url: "https://siem.acme.example/hooks" })).toBe("siem.acme.example");
  });
});

describe("the signing keys' posture", () => {
  it("is the Keys page's posture line, leading to the keys", () => {
    const [line] = signingKeyLines(
      [
        { status: "next", created_at: at(-31 * DAY) },
        { status: "active", created_at: at(-120 * DAY) },
      ],
      NOW,
    );

    expect(line).toMatchObject({
      state: "in-place",
      title: "The next key has been published for 31 days",
      action: { label: "Open the keys", href: "/keys" },
    });
    expect(signingKeyLines([{ status: "active", created_at: at(-DAY) }], NOW)[0]).toMatchObject({
      state: "attention",
      title: "There is no next key",
    });
  });

  it("needs attention when there is no key to sign with", () => {
    expect(signingKeyLines([], NOW)[0]).toMatchObject({ state: "attention", title: "There is no signing key" });
  });
});

describe("the operators' posture", () => {
  const api = { id: "rs_management" };

  it("is in place when the Management API asks for a second factor or a passkey, saying how this operator signed in", () => {
    expect(operatorLines({ ...api, mfaPolicy: "required" }, ["hwk", "mfa"])[0]).toMatchObject({
      state: "in-place",
      title: "Operators must sign in with a second factor",
      body: "Every Management API token comes from a multi-factor sign-in. You signed in with a passkey.",
      action: null,
    });
    expect(operatorLines({ ...api, mfaPolicy: "phishing_resistant" }, [])[0]).toMatchObject({
      title: "Operators must sign in with a passkey",
      body: "Every Management API token comes from a phishing-resistant sign-in.",
    });
  });

  it("recommends a second factor when a password is enough, leading to the Management API", () => {
    expect(operatorLines({ ...api, mfaPolicy: "optional" }, ["pwd"])[0]).toMatchObject({
      state: "recommended",
      title: "Operators may sign in with a password alone",
      action: { label: "Open the Management API", href: "/apis/rs_management" },
    });
  });
});

describe("the breached-password screening", () => {
  it("recommends turning it on where the server does not screen, with no action: it is set on the server", () => {
    expect(passwordScreeningLines({ breached_password_check: false })).toEqual([
      expect.objectContaining({
        key: "passwords",
        state: "recommended",
        title: "Breached-password screening is off",
        action: null,
      }),
    ]);
  });

  it("is in place where the server refuses breached passwords", () => {
    expect(passwordScreeningLines({ breached_password_check: true })[0]).toMatchObject({
      state: "in-place",
      title: "Breached passwords are refused",
      action: null,
    });
  });
});

describe("the applications' PKCE", () => {
  const app = (client_id: string, require_pkce = true) => ({ client_id, name: `App ${client_id}`, require_pkce });

  it("is in place when every application requires it, and says how many it read of how many", () => {
    expect(pkceLines([app("a"), app("b")], 2)[0]).toMatchObject({
      state: "in-place",
      title: "Every application uses PKCE",
    });
    expect(pkceLines([app("a")], 700)[0]?.body).toContain("Of the first 1 of 700 applications.");
  });

  it("names the applications that may leave it out, and leads to the first", () => {
    expect(pkceLines([app("a"), app("b", false)], 2)[0]).toMatchObject({
      state: "recommended",
      title: "App b may leave PKCE out",
      action: { label: "Open App b", href: "/applications/b" },
    });
    const many = pkceLines(
      ["c", "d", "e", "f"].map((id) => app(id, false)),
      4,
    )[0];
    expect(many?.title).toBe("4 applications may leave PKCE out");
    expect(many?.body).toMatch(/^App c, App d, App e and 1 more may redeem a code without its verifier/);
  });
});

describe("the posture as a whole", () => {
  it("lists what needs attention first, then the recommendations, then what is in place", () => {
    const line = (key: string, state: "attention" | "recommended" | "in-place") =>
      ({ key, state, title: key, body: "", action: null }) as const;

    expect(
      sortedLines([
        line("a", "in-place"),
        line("b", "recommended"),
        line("c", "attention"),
        line("d", "attention"),
      ]).map((each) => each.key),
    ).toEqual(["c", "d", "b", "a"]);
    expect(postureSummary([line("c", "attention"), line("d", "attention")])).toBe("2 things need your attention.");
    expect(postureSummary([line("c", "attention")])).toBe("One thing needs your attention.");
    expect(postureSummary([line("a", "in-place")])).toBe("Nothing needs your attention.");
  });
});
