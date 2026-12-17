import { describe, expect, it } from "vitest";

import { ClaviaManagementApi } from "@/adapters/management-api/clavia-management-api";
import { ManagementError } from "@/core/management/errors";

/** A fetch that records each request and answers from the script. */
function server(answer: (request: Request) => Response) {
  const requests: Request[] = [];
  const fetcher = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const request = input instanceof Request ? input : new Request(input, init);
    requests.push(request.clone());

    return answer(request);
  }) as typeof fetch;

  return { requests, api: new ClaviaManagementApi("https://management.clavia.test", "the-token", fetcher) };
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

const PAGE = { items: [], total: 0, page: 1, per_page: 25 };

describe("ClaviaManagementApi", () => {
  it("calls the API with the operator's token, as JSON", async () => {
    const { requests, api } = server(() => json(PAGE));

    await api.users.list();

    expect(requests[0]?.url).toBe("https://management.clavia.test/api/v1/users");
    expect(requests[0]?.headers.get("Authorization")).toBe("Bearer the-token");
    expect(requests[0]?.headers.get("Accept")).toBe("application/json");
  });

  it("pages and searches as the contract names it, and leaves out an empty search", async () => {
    const { requests, api } = server(() => json(PAGE));

    await api.users.list({ page: 3, perPage: 25, search: "  ada " });
    await api.clients.list({ search: "   " });

    expect(new URL(requests[0]!.url).search).toBe("?page=3&per_page=25&q=ada");
    expect(new URL(requests[1]!.url).search).toBe("");
  });

  it("reads people, applications and roles by id, each id a parameter of its own, never joined", async () => {
    const { requests, api } = server(() => json(PAGE));

    await api.users.list({ ids: ["3f8e2d1c-5b4a-4c9e-8d7f-6a5b4c3d2e1f", "0ce5e83d-dc05-4a31-a869-4eba42aaab18"] });
    await api.clients.list({ ids: ["reports,backend", "spa"], perPage: 100 });
    await api.roles.list({ ids: ["rol_S4f9Gh2Jk7Lp3Qa1"], perPage: 100 });

    expect(new URL(requests[0]!.url).searchParams.getAll("ids")).toEqual([
      "3f8e2d1c-5b4a-4c9e-8d7f-6a5b4c3d2e1f",
      "0ce5e83d-dc05-4a31-a869-4eba42aaab18",
    ]);
    expect(new URL(requests[1]!.url).pathname).toBe("/api/v1/clients");
    expect(new URL(requests[1]!.url).searchParams.getAll("ids")).toEqual(["reports,backend", "spa"]);
    expect(new URL(requests[1]!.url).searchParams.get("per_page")).toBe("100");
    expect(new URL(requests[2]!.url).pathname).toBe("/api/v1/roles");
    expect(new URL(requests[2]!.url).searchParams.getAll("ids")).toEqual(["rol_S4f9Gh2Jk7Lp3Qa1"]);
  });

  it("answers a read by no id with an empty page, without asking Clavia for every one", async () => {
    const { requests, api } = server(() => json(PAGE));

    await expect(api.users.list({ ids: [] })).resolves.toEqual({ items: [], total: 0, page: 1, per_page: 50 });
    await expect(api.clients.list({ ids: [], perPage: 100 })).resolves.toMatchObject({ items: [], per_page: 100 });
    await expect(api.roles.list({ ids: [] })).resolves.toMatchObject({ items: [], total: 0 });

    expect(requests).toEqual([]);
  });

  it("lists only the clients that registered themselves openly, when asked", async () => {
    const { requests, api } = server(() => json(PAGE));

    await api.clients.list({ registration: "open", search: "mcp" });
    await api.clients.list({ page: 2 });

    expect(Object.fromEntries(new URL(requests[0]!.url).searchParams)).toEqual({ q: "mcp", registration: "open" });
    expect(new URL(requests[1]!.url).search).toBe("?page=2");
  });

  it("lists the roles granting something on one API, each with how many hold it", async () => {
    const { requests, api } = server(() =>
      json({
        items: [
          {
            id: "r1",
            name: "Analyst",
            description: "",
            provisionable: false,
            created_at: "2026-01-01T00:00:00Z",
            user_count: 12,
          },
        ],
        total: 1,
        page: 1,
        per_page: 100,
      }),
    );

    const roles = await api.roles.list({ resourceServer: "rs_A7d2Kq9Lm4Xp1Zt8", page: 1, perPage: 100 });
    await api.roles.list({ search: "analyst" });

    expect(Object.fromEntries(new URL(requests[0]!.url).searchParams)).toEqual({
      page: "1",
      per_page: "100",
      resource_server: "rs_A7d2Kq9Lm4Xp1Zt8",
    });
    expect(new URL(requests[1]!.url).search).toBe("?q=analyst");
    expect(roles.items[0]?.user_count).toBe(12);
  });

  it("reads whether new passwords are screened against breached ones", async () => {
    const { requests, api } = server(() => json({ breached_password_check: false }));

    expect(await api.connections.passwordScreening()).toEqual({ breached_password_check: false });
    expect(`${requests[0]?.method} ${requests[0]?.url}`).toBe(
      "GET https://management.clavia.test/api/v1/password-screening",
    );
  });

  it("filters the audit trail with every parameter the contract defines", async () => {
    const { requests, api } = server(() => json(PAGE));

    await api.auditEvents.list({
      page: 2,
      perPage: 50,
      types: ["authentication.failed", "session.ended"],
      actorUserId: "u-1",
      clientId: "spa",
      target: { type: "user", id: "u-2" },
      outcome: "failure",
      since: new Date("2026-01-01T00:00:00Z"),
      until: new Date("2026-01-02T00:00:00Z"),
      amr: "mfa",
    });

    expect(Object.fromEntries(new URL(requests[0]!.url).searchParams)).toEqual({
      page: "2",
      per_page: "50",
      type: "authentication.failed,session.ended",
      actor_user_id: "u-1",
      client_id: "spa",
      target_type: "user",
      target_id: "u-2",
      outcome: "failure",
      since: "2026-01-01T00:00:00.000Z",
      until: "2026-01-02T00:00:00.000Z",
      amr: "mfa",
    });
  });

  it("lists the users created from an instant, when asked", async () => {
    const { requests, api } = server(() => json(PAGE));

    await api.users.list({ perPage: 1, createdSince: new Date("2026-12-14T00:00:00Z") });

    expect(Object.fromEntries(new URL(requests[0]!.url).searchParams)).toEqual({
      per_page: "1",
      created_since: "2026-12-14T00:00:00.000Z",
    });
  });

  it("encodes path parameters and sends bodies as JSON", async () => {
    const { requests, api } = server(() => json([]));

    await api.users.replaceRoles("u/1", ["rol_a", "rol_b"]);

    expect(requests[0]?.url).toBe("https://management.clavia.test/api/v1/users/u%2F1/roles");
    expect(requests[0]?.method).toBe("PUT");
    expect(await requests[0]?.json()).toEqual({ role_ids: ["rol_a", "rol_b"] });
  });

  it("takes a 204 as done", async () => {
    const { api } = server(() => new Response(null, { status: 204 }));

    await expect(api.users.delete("u-1")).resolves.toBeUndefined();
  });

  it("turns a refusal into a ManagementError", async () => {
    const { api } = server(() =>
      json({ type: "about:blank", title: "Conflict", status: 409, detail: "That address is taken." }, 409),
    );

    await expect(
      api.users.create({ email: "a@b.c", password: "x".repeat(8), email_verified: false, is_active: true }),
    ).rejects.toMatchObject({
      kind: "conflict",
      message: "That address is taken.",
    });
  });

  it("tells a client or a connection changed meanwhile from any other conflict (issue 256)", async () => {
    const { api } = server(() =>
      json(
        {
          type: "about:blank",
          title: "Conflict",
          status: 409,
          detail: "The client changed while this change was made: read it again and send it again.",
        },
        409,
      ),
    );

    await expect(api.clients.update("acme-reports", { name: "Reports" })).rejects.toMatchObject({ kind: "changed" });
    await expect(api.connections.update("password", { display_name: "Customers" })).rejects.toMatchObject({
      kind: "changed",
    });
    await expect(api.clients.rotateSecret("acme-reports")).rejects.toMatchObject({ kind: "conflict" });
  });

  it("asks Clavia to mail a user a password link and says which mail went out", async () => {
    const { requests, api } = server(() => json({ kind: "invitation" }, 202));

    const sent = await api.users.sendPasswordLink("u-1");

    expect(sent).toEqual({ kind: "invitation" });
    expect(requests[0]?.method).toBe("POST");
    expect(requests[0]?.url).toBe("https://management.clavia.test/api/v1/users/u-1/password-reset");
  });

  it.each([
    [409, "conflict"],
    [429, "rate_limited"],
    [503, "service_unavailable"],
  ] as const)("tells a refused password link (%i) from a failure", async (status, kind) => {
    const { api } = server(() => json({ type: "about:blank", title: "x", status, detail: "Deactivated." }, status));

    const failure = await api.users.sendPasswordLink("u-1").catch((error: unknown) => error);

    expect(failure).toMatchObject({ kind });
  });

  it("lists an account's passkeys and removes one, by the identifiers the contract names", async () => {
    const passkey = {
      id: "0f0c1d2e-3a4b-4c5d-8e6f-7a8b9c0d1e2f",
      name: "Laptop",
      synced: true,
      backed_up: true,
      aaguid: null,
      created_at: "2026-01-01T00:00:00Z",
      last_used_at: null,
    };
    const { requests, api } = server((request) =>
      request.method === "DELETE" ? new Response(null, { status: 204 }) : json([passkey]),
    );

    const passkeys = await api.users.passkeys("u-1");
    await api.users.removePasskey("u-1", passkey.id);

    expect(passkeys).toEqual([passkey]);
    expect(requests[0]?.url).toBe("https://management.clavia.test/api/v1/users/u-1/passkeys");
    expect(requests[1]?.method).toBe("DELETE");
    expect(requests[1]?.url).toBe(`https://management.clavia.test/api/v1/users/u-1/passkeys/${passkey.id}`);
  });

  it("says a passkey that is not the account's was not found", async () => {
    const { api } = server(() =>
      json({ type: "about:blank", title: "Not found", status: 404, detail: "No passkey." }, 404),
    );

    const failure = await api.users.removePasskey("u-1", "other").catch((error: unknown) => error);

    expect(failure).toMatchObject({ kind: "not_found" });
  });

  it("says the API is unavailable when it cannot be reached", async () => {
    const api = new ClaviaManagementApi("https://management.clavia.test", "t", (async () => {
      throw new TypeError("fetch failed");
    }) as typeof fetch);

    const failure = await api.roles.list().catch((error: unknown) => error);

    expect(failure).toBeInstanceOf(ManagementError);
    expect(failure).toMatchObject({ kind: "unavailable" });
  });

  describe("an application's logo", () => {
    const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

    it("downloads the image with the type Clavia recognised it as", async () => {
      const { requests, api } = server(
        () => new Response(PNG, { status: 200, headers: { "Content-Type": "image/png" } }),
      );

      const logo = await api.clients.logo("spa/one");

      expect(requests[0]?.url).toBe("https://management.clavia.test/api/v1/clients/spa%2Fone/logo");
      expect(logo.type).toBe("image/png");
      expect(new Uint8Array(logo.bytes)).toEqual(PNG);
    });

    it("uploads the bytes as they are, with their type, never as JSON", async () => {
      const { requests, api } = server(() => new Response(null, { status: 204 }));

      await api.clients.setLogo("spa", { type: "image/png", bytes: PNG.buffer });

      expect(requests[0]?.method).toBe("PUT");
      expect(requests[0]?.headers.get("Content-Type")).toBe("image/png");
      expect(new Uint8Array(await requests[0]!.arrayBuffer())).toEqual(PNG);
    });

    it("says what Clavia refused in the image, and that an application has none", async () => {
      const { api } = server((request) =>
        request.method === "PUT"
          ? json(
              {
                type: "about:blank",
                title: "Unprocessable",
                status: 422,
                detail: "A logo is a PNG, JPEG or WebP image.",
              },
              422,
            )
          : json({ type: "about:blank", title: "Not found", status: 404, detail: "No such logo." }, 404),
      );

      await expect(api.clients.setLogo("spa", { type: "image/svg+xml", bytes: PNG.buffer })).rejects.toMatchObject({
        kind: "invalid",
      });
      await expect(api.clients.logo("spa")).rejects.toMatchObject({ kind: "not_found" });
      await expect(api.clients.removeLogo("spa")).rejects.toMatchObject({ kind: "not_found" });
    });
  });

  describe("signing keys", () => {
    const retired = {
      kid: "old",
      algorithm: "RS256",
      status: "retired",
      published: true,
      created_at: "2026-01-01T00:00:00Z",
      retired_at: "2026-02-01T00:00:00Z",
      published_until: "2026-03-01T00:00:00Z",
    };

    it("lists the keys the API names, never asking for more than the list", async () => {
      const { requests, api } = server(() => json([{ ...retired, kid: "new", status: "active" }, retired]));

      const keys = await api.signingKeys.list();

      expect(requests[0]?.method).toBe("GET");
      expect(requests[0]?.url).toBe("https://management.clavia.test/api/v1/signing-keys");
      expect(keys.map((key) => key.kid)).toEqual(["new", "old"]);
    });

    it("rotates with a POST and no body, and returns the new key, the one it replaced and the next one", async () => {
      const { requests, api } = server(() =>
        json({
          active: { ...retired, kid: "new", status: "active" },
          retired,
          next: { ...retired, kid: "next", status: "next" },
          revoked: [],
        }),
      );

      const rotation = await api.signingKeys.rotate();

      expect(requests[0]?.method).toBe("POST");
      expect(requests[0]?.url).toBe("https://management.clavia.test/api/v1/signing-keys/rotate");
      expect(await requests[0]?.text()).toBe("");
      expect(rotation.active.kid).toBe("new");
      expect(rotation.retired?.kid).toBe("old");
      expect(rotation.next.kid).toBe("next");
    });

    it("rotates and revokes with a body saying so", async () => {
      const { requests, api } = server(() =>
        json({
          active: { ...retired, kid: "fresh", status: "active" },
          retired: null,
          next: { ...retired, kid: "next", status: "next" },
          revoked: [{ ...retired, kid: "old", status: "revoked" }],
        }),
      );

      const rotation = await api.signingKeys.rotate({ revoke: true });

      expect(await requests[0]?.json()).toEqual({ revoke: true });
      expect(rotation.revoked.map((key) => key.kid)).toEqual(["old"]);
    });

    it("prepares a next key, and revokes a retired one by its id", async () => {
      const { requests, api } = server((request) =>
        json({ ...retired, kid: "k", status: request.url.endsWith("/next") ? "next" : "revoked" }),
      );

      expect((await api.signingKeys.prepareNext()).status).toBe("next");
      expect((await api.signingKeys.revoke("a/b")).status).toBe("revoked");

      expect(requests.map((request) => `${request.method} ${request.url}`)).toEqual([
        "POST https://management.clavia.test/api/v1/signing-keys/next",
        "POST https://management.clavia.test/api/v1/signing-keys/a%2Fb/revoke",
      ]);
    });

    it("previews a key's revocation by its id, revoking nothing", async () => {
      const preview = {
        kid: "a/b",
        status: "retired",
        signed_from: "2026-01-15T10:00:00Z",
        signed_until: "2026-03-01T00:00:00Z",
        access_tokens: { exact: 12, estimated: 1890 },
      };
      const { requests, api } = server(() => json(preview));

      expect(await api.signingKeys.previewRevocation("a/b")).toEqual(preview);
      expect(`${requests[0]?.method} ${requests[0]?.url}`).toBe(
        "GET https://management.clavia.test/api/v1/signing-keys/a%2Fb/revocation",
      );
    });

    it("says so when the keys live at another provider", async () => {
      const { api } = server(() =>
        json(
          { type: "about:blank", title: "Conflict", status: 409, detail: "The keys are kept by the provider." },
          409,
        ),
      );

      await expect(api.signingKeys.list()).rejects.toMatchObject({
        kind: "conflict",
        message: "The keys are kept by the provider.",
      });
    });
  });

  describe("encryption keys", () => {
    const retired = {
      kid: "old",
      algorithm: "RSA-OAEP-256",
      bits: 3072,
      status: "retired",
      published: false,
      decrypts: true,
      created_at: "2026-01-01T00:00:00Z",
      activated_at: "2026-01-01T00:00:00Z",
      retired_at: "2026-02-01T00:00:00Z",
      decrypts_until: "2026-02-08T00:00:00Z",
    };

    it("lists, rotates and prepares a next key at the paths the contract names", async () => {
      const { requests, api } = server((request) => {
        if (request.url.endsWith("/rotate")) {
          return json({
            active: { ...retired, kid: "new", status: "active", retired_at: null, decrypts_until: null },
            retired,
            next: {
              ...retired,
              kid: "next",
              status: "next",
              activated_at: null,
              retired_at: null,
              decrypts_until: null,
            },
          });
        }
        return request.url.endsWith("/next") ? json({ ...retired, kid: "next", status: "next" }, 201) : json([retired]);
      });

      expect((await api.encryptionKeys.list()).map((key) => key.kid)).toEqual(["old"]);
      const rotation = await api.encryptionKeys.rotate();
      expect((await api.encryptionKeys.prepareNext()).status).toBe("next");

      expect(rotation.active.kid).toBe("new");
      expect(rotation.retired?.kid).toBe("old");
      expect(requests.map((request) => `${request.method} ${request.url}`)).toEqual([
        "GET https://management.clavia.test/api/v1/encryption-keys",
        "POST https://management.clavia.test/api/v1/encryption-keys/rotate",
        "POST https://management.clavia.test/api/v1/encryption-keys/next",
      ]);
      expect(await requests[1]?.text()).toBe("");
    });

    it("says so when a KMS holds them", async () => {
      const { api } = server(() =>
        json({ type: "about:blank", title: "Conflict", status: 409, detail: "Kept at the provider." }, 409),
      );

      await expect(api.encryptionKeys.list()).rejects.toMatchObject({ kind: "conflict" });
    });
  });

  describe("what an application encrypts its requests with", () => {
    it("sends both members as the contract names them, and nothing else of the client", async () => {
      const { requests, api } = server(() =>
        json({
          client_id: "web",
          request_object_encryption_alg: "RSA-OAEP-256",
          request_object_encryption_enc: "A256GCM",
        }),
      );

      await api.clients.update("web", {
        request_object_encryption_alg: "RSA-OAEP-256",
        request_object_encryption_enc: "A256GCM",
      });

      expect(requests[0]?.method).toBe("PATCH");
      expect(await requests[0]?.json()).toEqual({
        request_object_encryption_alg: "RSA-OAEP-256",
        request_object_encryption_enc: "A256GCM",
      });
    });
  });

  describe("pushed authorization requests on an application", () => {
    it("sends the requirement as the contract names it, and nothing else of the client", async () => {
      const { requests, api } = server(() => json({ client_id: "web", require_pushed_authorization_requests: true }));

      const client = await api.clients.update("web", { require_pushed_authorization_requests: true });

      expect(requests[0]?.method).toBe("PATCH");
      expect(requests[0]?.url).toBe("https://management.clavia.test/api/v1/clients/web");
      expect(await requests[0]?.json()).toEqual({ require_pushed_authorization_requests: true });
      expect(client.require_pushed_authorization_requests).toBe(true);
    });
  });

  describe("DPoP on an application", () => {
    it("sends the requirement as the contract names it, and nothing else of the client", async () => {
      const { requests, api } = server(() => json({ client_id: "spa", dpop_bound_access_tokens: true }));

      const client = await api.clients.update("spa", { dpop_bound_access_tokens: true });

      expect(requests[0]?.method).toBe("PATCH");
      expect(requests[0]?.url).toBe("https://management.clavia.test/api/v1/clients/spa");
      expect(await requests[0]?.json()).toEqual({ dpop_bound_access_tokens: true });
      expect(client.dpop_bound_access_tokens).toBe(true);
    });

    it("lets Clavia refuse it where it cannot be honoured, and names the field", async () => {
      const { api } = server(() =>
        json(
          {
            title: "Unprocessable Content",
            status: 422,
            detail: "The request was refused.",
            errors: [
              { pointer: "/dpop_bound_access_tokens", detail: "A public client cannot be required to use DPoP." },
            ],
          },
          422,
        ),
      );

      await expect(api.clients.update("spa", { dpop_bound_access_tokens: true })).rejects.toMatchObject({
        kind: "invalid",
        fields: [{ pointer: "/dpop_bound_access_tokens" }],
      });
    });
  });

  describe("initial access tokens", () => {
    const token = {
      id: "0198f7a1-0000-7000-8000-000000000001",
      description: "Acme",
      created_at: "2026-11-23T10:00:00Z",
      expires_at: "2026-11-30T10:00:00Z",
      max_uses: 3,
      uses: 1,
      state: "active",
      revoked_at: null,
    };

    it("lists a page, searching the description", async () => {
      const { requests, api } = server(() => json({ items: [token], total: 1, page: 2, per_page: 25 }));

      const page = await api.initialAccessTokens.list({ page: 2, perPage: 25, search: " acme " });

      expect(new URL(requests[0]!.url).pathname).toBe("/api/v1/initial-access-tokens");
      expect(new URL(requests[0]!.url).search).toBe("?page=2&per_page=25&q=acme");
      expect(page.items[0]?.description).toBe("Acme");
    });

    it("lists only the tokens in a state, when asked", async () => {
      const { requests, api } = server(() => json(PAGE));

      await api.initialAccessTokens.list({ state: "used_up", search: "acme" });

      expect(Object.fromEntries(new URL(requests[0]!.url).searchParams)).toEqual({ q: "acme", state: "used_up" });
    });

    it("reads how registration is open on the server, and how long unused registrations are kept", async () => {
      const policy = {
        mode: "open",
        unused_lifetime_days: 30,
        open_unused_lifetime_days: 1,
        open_idle_lifetime_days: 45,
      };
      const { requests, api } = server(() => json(policy));

      expect(await api.initialAccessTokens.policy()).toEqual(policy);
      expect(`${requests[0]?.method} ${requests[0]?.url}`).toBe(
        "GET https://management.clavia.test/api/v1/client-registration",
      );
    });

    it("issues a token with what was asked, and hands back its value", async () => {
      const { requests, api } = server(() => json({ ...token, token: "iat-secret" }, 201));

      const issued = await api.initialAccessTokens.issue({ description: "Acme", max_uses: 3, expires_in: 604800 });

      expect(requests[0]?.method).toBe("POST");
      expect(await requests[0]?.json()).toEqual({ description: "Acme", max_uses: 3, expires_in: 604800 });
      expect(issued.token).toBe("iat-secret");
    });

    it("revokes by id", async () => {
      const { requests, api } = server(() => new Response(null, { status: 204 }));

      await api.initialAccessTokens.revoke(token.id);

      expect(requests[0]?.method).toBe("DELETE");
      expect(requests[0]?.url).toBe(`https://management.clavia.test/api/v1/initial-access-tokens/${token.id}`);
    });

    it("names the field Clavia refuses", async () => {
      const { api } = server(() =>
        json(
          {
            title: "Unprocessable Content",
            status: 422,
            detail: "The request was refused.",
            errors: [{ pointer: "/max_uses", detail: "Must be at most 1000." }],
          },
          422,
        ),
      );

      await expect(
        api.initialAccessTokens.issue({ description: "x", max_uses: 5000, expires_in: 3600 }),
      ).rejects.toMatchObject({
        kind: "invalid",
        fields: [{ pointer: "/max_uses" }],
      });
    });
  });

  describe("provisioning tokens", () => {
    const token = {
      id: "0198f7a1-0000-7000-8000-000000000002",
      connection: "acme-entra",
      description: "Entra ID",
      created_at: "2026-11-23T10:00:00Z",
      expires_at: "2027-11-23T10:00:00Z",
      expiring_soon: false,
      state: "active",
      revoked_at: null,
      subject_attribute: "externalId",
      addresses_trusted: false,
      delete_deactivates: false,
    };

    it("lists one connection's tokens", async () => {
      const { requests, api } = server(() => json({ items: [token], total: 1, page: 1, per_page: 25 }));

      const page = await api.provisioningTokens.list({ connection: "acme-entra", perPage: 25 });

      expect(new URL(requests[0]!.url).pathname).toBe("/api/v1/provisioning-tokens");
      expect(new URL(requests[0]!.url).search).toBe("?per_page=25&connection=acme-entra");
      expect(page.items[0]?.connection).toBe("acme-entra");
    });

    it("issues a token with what was asked, and hands back its value and the base URL", async () => {
      const base_url = "https://management.clavia.test/scim/v2";
      const { requests, api } = server(() => json({ ...token, token: "scim-secret", base_url }, 201));

      const issued = await api.provisioningTokens.issue({
        connection: "acme-entra",
        description: "Entra ID",
        expires_in: 31_536_000,
        subject_attribute: "externalId",
        addresses_trusted: false,
        delete_deactivates: false,
      });

      expect(requests[0]?.method).toBe("POST");
      expect(await requests[0]?.json()).toMatchObject({ connection: "acme-entra", expires_in: 31_536_000 });
      expect(issued.token).toBe("scim-secret");
      expect(issued.base_url).toBe(base_url);
    });

    it("revokes by id", async () => {
      const { requests, api } = server(() => new Response(null, { status: 204 }));

      await api.provisioningTokens.revoke(token.id);

      expect(requests[0]?.method).toBe("DELETE");
      expect(requests[0]?.url).toBe(`https://management.clavia.test/api/v1/provisioning-tokens/${token.id}`);
    });
  });

  describe("webhooks", () => {
    const endpoint = {
      id: "6b0e5c9a-2f4d-4a1e-9b3c-7d8e9f0a1b2c",
      url: "https://siem.acme.example/hooks/clavia",
      description: "SIEM",
      events: ["user.created"],
      is_enabled: true,
      disabled_reason: null,
      failing_since: null,
      previous_secret_until: null,
      created_at: "2026-03-04T09:00:00Z",
      updated_at: "2026-03-04T09:00:00Z",
    };
    const base = "https://management.clavia.test/api/v1/webhooks";

    it("lists the endpoints, all of them", async () => {
      const { requests, api } = server(() => json([endpoint]));

      const endpoints = await api.webhooks.list();

      expect(requests[0]?.url).toBe(base);
      expect(endpoints).toEqual([endpoint]);
    });

    it("registers an endpoint and hands back its secret", async () => {
      const { requests, api } = server(() => json({ ...endpoint, secret: "whsec_abc" }, 201));

      const created = await api.webhooks.create({ url: endpoint.url, description: "SIEM", events: ["*"] });

      expect(requests[0]?.method).toBe("POST");
      expect(await requests[0]?.json()).toEqual({ url: endpoint.url, description: "SIEM", events: ["*"] });
      expect(created.secret).toBe("whsec_abc");
    });

    it("sends only what changes, and switches an endpoint off", async () => {
      const { requests, api } = server(() => json({ ...endpoint, is_enabled: false }));

      await api.webhooks.update(endpoint.id, { is_enabled: false });

      expect(requests[0]?.method).toBe("PATCH");
      expect(requests[0]?.url).toBe(`${base}/${endpoint.id}`);
      expect(await requests[0]?.json()).toEqual({ is_enabled: false });
    });

    it("rotates the secret, tests and deletes by id", async () => {
      const { requests, api } = server((request) =>
        request.url.endsWith("/rotate-secret")
          ? json({ ...endpoint, secret: "whsec_new" })
          : new Response(null, { status: request.method === "POST" ? 202 : 204 }),
      );

      const rotated = await api.webhooks.rotateSecret(endpoint.id);
      await api.webhooks.test(endpoint.id);
      await api.webhooks.delete(endpoint.id);

      expect(rotated.secret).toBe("whsec_new");
      expect(requests.map((request) => `${request.method} ${new URL(request.url).pathname}`)).toEqual([
        `POST /api/v1/webhooks/${endpoint.id}/rotate-secret`,
        `POST /api/v1/webhooks/${endpoint.id}/test`,
        `DELETE /api/v1/webhooks/${endpoint.id}`,
      ]);
    });

    it("pages the delivery log", async () => {
      const { requests, api } = server(() => json(PAGE));

      await api.webhooks.deliveries(endpoint.id, { page: 2, perPage: 25 });

      expect(requests[0]?.url).toBe(`${base}/${endpoint.id}/deliveries?page=2&per_page=25`);
    });

    it("names the field Clavia refuses", async () => {
      const { api } = server(() =>
        json(
          {
            title: "Unprocessable Content",
            status: 422,
            detail: "The request was refused.",
            errors: [{ pointer: "/url", detail: "The URL must be https." }],
          },
          422,
        ),
      );

      await expect(
        api.webhooks.create({ url: "http://x.test/", description: "", events: ["*"] }),
      ).rejects.toMatchObject({
        kind: "invalid",
        fields: [{ pointer: "/url" }],
      });
    });
  });

  describe("tenants", () => {
    const tenant = {
      id: "8d1f4b6e-2a7c-4e93-b5d0-6c3a9f1e7b24",
      slug: "acme-reports",
      name: "Acme Reports",
      system: false,
      issuer: "https://auth.acme-reports.clavia.test",
      hosts: { auth: "auth.acme-reports.clavia.test", management: "management.acme-reports.clavia.test" },
      created_at: "2026-12-16T10:00:00Z",
    };
    const base = "https://management.clavia.test/api/v1/tenants";

    it("lists a page, searching the slug and the name", async () => {
      const { requests, api } = server(() => json({ ...PAGE, items: [tenant], total: 1 }));

      const page = await api.tenants.list({ search: "acme", page: 2, perPage: 25 });

      expect(requests[0]?.url).toBe(`${base}?page=2&per_page=25&q=acme`);
      expect(page.items).toEqual([tenant]);
    });

    it("creates one, with its administrator, and hands back the bootstrap client's secret", async () => {
      const created = {
        ...tenant,
        bootstrap_client: { client_id: "Tq7wN2kP9xL4mR8vB3cZ6hJ1dF5gS0aY", client_secret: "s".repeat(43) },
        invitation: "sent",
      };
      const { requests, api } = server(() => json(created, 201));

      const answer = await api.tenants.create({
        slug: "acme-reports",
        name: "Acme Reports",
        administrator: { email: "ada@acme.example" },
      });

      expect(requests[0]?.method).toBe("POST");
      expect(requests[0]?.url).toBe(base);
      expect(await requests[0]?.json()).toEqual({
        slug: "acme-reports",
        name: "Acme Reports",
        administrator: { email: "ada@acme.example" },
      });
      expect(answer.bootstrap_client.client_secret).toBe("s".repeat(43));
      expect(answer.invitation).toBe("sent");
    });

    it("renames one by id, sending the name alone", async () => {
      const { requests, api } = server(() => json({ ...tenant, name: "Acme Europe" }));

      await api.tenants.update(tenant.id, { name: "Acme Europe" });

      expect(requests[0]?.method).toBe("PATCH");
      expect(requests[0]?.url).toBe(`${base}/${tenant.id}`);
      expect(await requests[0]?.json()).toEqual({ name: "Acme Europe" });
    });

    it("deletes one with the confirmation Clavia asks for", async () => {
      const { requests, api } = server(() => new Response(null, { status: 204 }));

      await api.tenants.delete(tenant.id);

      expect(requests[0]?.method).toBe("DELETE");
      expect(requests[0]?.url).toBe(`${base}/${tenant.id}?confirm=delete`);
    });

    it("reads a tenant's keys at the provider, and names them by usage", async () => {
      const keys = {
        signing: { active: "arn:aws:kms:eu-west-1:111122223333:key/one", next: null, retired: [] },
        encryption: null,
        saml_signing: null,
        saml_encryption: null,
      };
      const { requests, api } = server(() => json(keys));

      expect(await api.tenants.keys(tenant.id)).toEqual(keys);
      await api.tenants.setKeys(tenant.id, { signing: { active: "arn:aws:kms:eu-west-1:111122223333:key/one" } });

      expect(requests[0]?.url).toBe(`${base}/${tenant.id}/keys`);
      expect(`${requests[1]?.method} ${requests[1]?.url}`).toBe(`PUT ${base}/${tenant.id}/keys`);
      expect(await requests[1]?.json()).toEqual({ signing: { active: "arn:aws:kms:eu-west-1:111122223333:key/one" } });
    });

    it("says a taken slug is a conflict, and the system tenant's deletion too", async () => {
      const { api } = server(() =>
        json({ title: "Conflict", status: 409, detail: "The system tenant cannot be deleted." }, 409),
      );

      await expect(api.tenants.delete("00000000-0000-4000-8000-000000000000")).rejects.toMatchObject({
        kind: "conflict",
      });
    });
  });

  describe("custom domains", () => {
    const domain = {
      id: "6b1f9d2e-4c3a-4e8b-9a7d-2f5e8c1b0a93",
      domain: "login.acme-reports.example",
      status: "pending",
      issuer: "https://login.acme-reports.example",
      verification: {
        type: "TXT",
        name: "_clavia-challenge.login.acme-reports.example",
        value: "clavia-domain-verification=Hq7Lr2Vx9Kc4Np8Zt3Wd6Fm1Bs5Gy0Ja",
      },
      cname_target: "edge.clavia.test",
      created_at: "2026-12-17T10:00:00Z",
      verified_at: null,
      failing_since: null,
      lapsed_at: null,
    };
    const base = "https://management.clavia.test/api/v1/custom-domains";

    it("lists every one at once, never paged", async () => {
      const { requests, api } = server(() => json([domain]));

      expect(await api.customDomains.list()).toEqual([domain]);
      expect(requests[0]?.url).toBe(base);
    });

    it("adds one by its name, and hands back the record to publish", async () => {
      const { requests, api } = server(() => json(domain, 201));

      const added = await api.customDomains.create({ domain: "login.acme-reports.example" });

      expect(requests[0]?.method).toBe("POST");
      expect(await requests[0]?.json()).toEqual({ domain: "login.acme-reports.example" });
      expect(added.verification.value).toBe(domain.verification.value);
    });

    it("asks for one to be verified, and deletes one, by id", async () => {
      const { requests, api } = server((request) =>
        request.method === "DELETE" ? new Response(null, { status: 204 }) : json({ ...domain, status: "verified" }),
      );

      const verified = await api.customDomains.verify(domain.id);
      await api.customDomains.delete(domain.id);

      expect(requests[0]?.method).toBe("POST");
      expect(requests[0]?.url).toBe(`${base}/${domain.id}/verify`);
      expect(verified.status).toBe("verified");
      expect(requests[1]?.method).toBe("DELETE");
      expect(requests[1]?.url).toBe(`${base}/${domain.id}`);
    });

    it("says a record not found is a conflict", async () => {
      const { api } = server(() => json({ title: "Conflict", status: 409, detail: "No TXT record holds it." }, 409));

      await expect(api.customDomains.verify(domain.id)).rejects.toMatchObject({ kind: "conflict" });
    });
  });

  describe("organizations", () => {
    const organization = {
      id: "org_K4q8Zt2Lm6Xp9Wd3",
      name: "initech",
      display_name: "Initech",
      metadata: { plan: "enterprise" },
      created_at: "2026-12-17T10:00:00Z",
    };
    const base = "https://management.clavia.test/api/v1/organizations";
    const ADA = "3f8e2d1c-5b4a-4c9e-8d7f-6a5b4c3d2e1f";

    it("lists a page, searching the name and the display name", async () => {
      const { requests, api } = server(() => json({ ...PAGE, items: [organization], total: 1 }));

      const page = await api.organizations.list({ search: "init", page: 2, perPage: 25 });

      expect(requests[0]?.url).toBe(`${base}?page=2&per_page=25&q=init`);
      expect(page.items).toEqual([organization]);
    });

    it("creates one, changes one and deletes one", async () => {
      const { requests, api } = server((request) =>
        request.method === "DELETE" ? new Response(null, { status: 204 }) : json(organization, 201),
      );

      await api.organizations.create({ name: "initech", display_name: "Initech" });
      await api.organizations.update(organization.id, { metadata: {} });
      await api.organizations.delete(organization.id);

      expect(requests.map((request) => `${request.method} ${request.url}`)).toEqual([
        `POST ${base}`,
        `PATCH ${base}/${organization.id}`,
        `DELETE ${base}/${organization.id}`,
      ]);
      expect(await requests[1]?.json()).toEqual({ metadata: {} });
    });

    it("pages its members, adds several at once and removes one", async () => {
      const { requests, api } = server((request) =>
        request.method === "GET" ? json(PAGE) : new Response(null, { status: 204 }),
      );

      await api.organizations.members(organization.id, { page: 3, perPage: 25 });
      await api.organizations.addMembers(organization.id, [ADA, "9b2c7e4a-1d3f-4a6b-9c8e-2f1a0b3c4d5e"]);
      await api.organizations.removeMember(organization.id, ADA);

      expect(requests[0]?.url).toBe(`${base}/${organization.id}/members?page=3&per_page=25`);
      expect(requests[1]?.method).toBe("POST");
      expect(await requests[1]?.json()).toEqual({ user_ids: [ADA, "9b2c7e4a-1d3f-4a6b-9c8e-2f1a0b3c4d5e"] });
      expect(`${requests[2]?.method} ${requests[2]?.url}`).toBe(`DELETE ${base}/${organization.id}/members/${ADA}`);
    });

    it("reads a person's organizations, and their permissions within one or everywhere", async () => {
      const { requests, api } = server(() => json([]));

      await api.users.organizations(ADA);
      await api.users.permissions(ADA, organization.id);
      await api.users.permissions(ADA);

      const user = "https://management.clavia.test/api/v1/users";
      expect(requests.map((request) => request.url)).toEqual([
        `${user}/${ADA}/organizations`,
        `${user}/${ADA}/permissions?organization=${organization.id}`,
        `${user}/${ADA}/permissions`,
      ]);
    });

    it("reads, gives and takes a member's roles within it", async () => {
      const { requests, api } = server((request) =>
        request.method === "GET" ? json([]) : new Response(null, { status: 204 }),
      );

      await api.organizations.memberRoles(organization.id, ADA);
      await api.organizations.giveRoles(organization.id, ADA, ["rol_Auditors000000000"]);
      await api.organizations.takeRole(organization.id, ADA, "rol_Auditors000000000");

      const roles = `${base}/${organization.id}/members/${ADA}/roles`;
      expect(requests.map((request) => `${request.method} ${request.url}`)).toEqual([
        `GET ${roles}`,
        `POST ${roles}`,
        `DELETE ${roles}/rol_Auditors000000000`,
      ]);
      expect(await requests[1]?.json()).toEqual({ role_ids: ["rol_Auditors000000000"] });
    });
  });

  describe("branding", () => {
    const base = "https://management.clavia.test/api/v1/branding";
    const look = {
      display_name: "Acme",
      accent_color: "#0f766e",
      page_background: { light: "#f7f4ee", dark: null },
      logo_version: null,
      css_version: null,
    };

    it("reads the tenant's look, and changes only what it is given", async () => {
      const { requests, api } = server(() => json(look));

      expect(await api.branding.get()).toEqual(look);
      await api.branding.update({ page_background: { dark: "#101820" } });

      expect(requests[0]?.url).toBe(base);
      expect(`${requests[1]?.method} ${requests[1]?.url}`).toBe(`PATCH ${base}`);
      expect(await requests[1]?.json()).toEqual({ page_background: { dark: "#101820" } });
    });

    it("sends a logo as the image it is, and removes it", async () => {
      const { requests, api } = server(() => new Response(null, { status: 204 }));

      await api.branding.setLogo({ type: "image/png", bytes: new Uint8Array([137, 80, 78, 71]).buffer });
      await api.branding.removeLogo();

      expect(`${requests[0]?.method} ${requests[0]?.url}`).toBe(`PUT ${base}/logo`);
      expect(requests[0]?.headers.get("Content-Type")).toBe("image/png");
      expect(`${requests[1]?.method} ${requests[1]?.url}`).toBe(`DELETE ${base}/logo`);
    });

    it("reads and changes an organization's look, and its logo", async () => {
      const { requests, api } = server((request) =>
        request.method === "GET" || request.method === "PATCH"
          ? json({
              display_name: "Initech",
              accent_color: null,
              page_background: { light: null, dark: null },
              logo_version: null,
            })
          : new Response(null, { status: 204 }),
      );
      const organization = "https://management.clavia.test/api/v1/organizations/org_K4q8Zt2Lm6Xp9Wd3/branding";

      await api.branding.organization("org_K4q8Zt2Lm6Xp9Wd3");
      await api.branding.updateOrganization("org_K4q8Zt2Lm6Xp9Wd3", { accent_color: "#1f2a44" });
      await api.branding.setOrganizationLogo("org_K4q8Zt2Lm6Xp9Wd3", { type: "image/png", bytes: new ArrayBuffer(4) });
      await api.branding.removeOrganizationLogo("org_K4q8Zt2Lm6Xp9Wd3");

      expect(requests.map((request) => `${request.method} ${request.url}`)).toEqual([
        `GET ${organization}`,
        `PATCH ${organization}`,
        `PUT ${organization}/logo`,
        `DELETE ${organization}/logo`,
      ]);
      expect(await requests[1]?.json()).toEqual({ accent_color: "#1f2a44" });
    });

    it("sets the stylesheet, and says each refusal at /css", async () => {
      const { requests, api } = server(() =>
        json(
          {
            title: "Unprocessable Content",
            status: 422,
            errors: [{ pointer: "/css", line: 2, detail: "This at-rule is not allowed." }],
          },
          422,
        ),
      );

      await expect(api.branding.setCss("a { color: red; }\n@import url(x);")).rejects.toMatchObject({
        kind: "invalid",
        fields: [{ pointer: "/css", detail: "This at-rule is not allowed." }],
      });
      expect(`${requests[0]?.method} ${requests[0]?.url}`).toBe(`PUT ${base}/css`);
      expect(await requests[0]?.json()).toEqual({ css: "a { color: red; }\n@import url(x);" });
    });
  });

  describe("SAML", () => {
    const base = "https://management.clavia.test/api/v1";

    it("registers a SAML connection with the identity provider's metadata URL and options", async () => {
      const { requests, api } = server(() => json({ name: "acme" }, 201));

      await api.connections.create({
        name: "acme",
        display_name: "Acme",
        strategy: "saml",
        is_enabled: true,
        is_domain_connection: false,
        allow_sign_up: false,
        require_verified_email: false,
        require_provisioning: false,
        saml: {
          metadata_url: "https://idp.example/metadata",
          name_id_format: "urn:oasis:names:tc:SAML:2.0:nameid-format:persistent",
          email_trusted: true,
          sign_requests: true,
          require_encryption: false,
          require_gcm: false,
        },
      });

      expect(await requests[0]?.json()).toMatchObject({
        strategy: "saml",
        saml: { metadata_url: "https://idp.example/metadata", email_trusted: true, require_gcm: false },
      });
    });

    it("reads the metadata again, by connection name", async () => {
      const { requests, api } = server(() => json({ name: "acme" }));

      await api.connections.refreshMetadata("acme");

      expect(requests[0]?.method).toBe("POST");
      expect(requests[0]?.url).toBe(`${base}/connections/acme/refresh-metadata`);
    });

    it("points at the metadata URL when the identity provider's metadata is refused", async () => {
      const { api } = server(() =>
        json(
          {
            title: "Unprocessable Content",
            status: 422,
            detail: "The request was refused.",
            errors: [{ pointer: "/saml/metadata_url", detail: "It must be https." }],
          },
          422,
        ),
      );

      await expect(api.connections.refreshMetadata("acme")).rejects.toMatchObject({
        kind: "invalid",
        fields: [{ pointer: "/saml/metadata_url" }],
      });
    });

    it("lists and rotates the service provider keys, and says so when they live in a KMS", async () => {
      const { requests, api } = server((request) =>
        request.method === "POST"
          ? json({ type: "about:blank", title: "Conflict", status: 409, detail: "The keys are kept in a KMS." }, 409)
          : json([]),
      );

      await expect(api.samlKeys.list()).resolves.toEqual([]);
      await expect(api.samlKeys.rotate()).rejects.toMatchObject({ kind: "conflict" });

      expect(requests.map((request) => `${request.method} ${new URL(request.url).pathname}`)).toEqual([
        "GET /api/v1/saml-keys",
        "POST /api/v1/saml-keys/rotate",
      ]);
    });
  });

  describe("an API's authorization", () => {
    const MODEL = { schema_version: "1.1" as const, type_definitions: [{ type: "user" }, { type: "report" }] };
    const SETTINGS = {
      enabled: true,
      store_id: "01JQ8ZK3V6M2XW4T9B7N5R1CDE",
      model_id: "01JQ8ZK4A2HG7Y3W5P9S1T6VQF",
      model: MODEL,
      clients: ["reports-api"],
      denial_reasons: false,
    };
    const route = (request: Request) =>
      `${request.method} ${new URL(request.url).pathname}${new URL(request.url).search}`;

    it("reads, turns on, turns off and deletes the store, by the operations the contract names", async () => {
      const { requests, api } = server((request) =>
        request.method === "DELETE" ? new Response(null, { status: 204 }) : json(SETTINGS),
      );

      await expect(api.authorization.get("rs_1")).resolves.toEqual(SETTINGS);
      await api.authorization.put("rs_1", { model: MODEL, clients: ["reports-api"], denial_reasons: true });
      await api.authorization.turnOff("rs_1");
      await api.authorization.deleteStore("rs_1");

      expect(requests.map(route)).toEqual([
        "GET /api/v1/resource-servers/rs_1/authorization",
        "PUT /api/v1/resource-servers/rs_1/authorization",
        "DELETE /api/v1/resource-servers/rs_1/authorization",
        "DELETE /api/v1/resource-servers/rs_1/authorization?confirm=delete",
      ]);
      expect(await requests[1]!.json()).toEqual({ model: MODEL, clients: ["reports-api"], denial_reasons: true });
    });

    it("pages model versions and relationships by the engine's token, and leaves out what was not asked", async () => {
      const { requests, api } = server(() => json({ items: [] }));

      await api.authorization.models("rs_1");
      await api.authorization.models("rs_1", { pageSize: 5, pageToken: "next" });
      await api.authorization.relationships("rs_1", "report:q3&q4", { pageToken: "" });

      expect(requests.map(route)).toEqual([
        "GET /api/v1/resource-servers/rs_1/authorization/models",
        "GET /api/v1/resource-servers/rs_1/authorization/models?page_size=5&page_token=next",
        "GET /api/v1/resource-servers/rs_1/authorization/relationships?object=report%3Aq3%26q4",
      ]);
    });

    it("tries a decision with AuthZEN's question and returns the decision with its kind and model version", async () => {
      const answer = { decision: false, context: { reason: "no_relation", model_id: SETTINGS.model_id } };
      const { requests, api } = server(() => json(answer));
      const question = {
        subject: { type: "user", id: "u-1" },
        action: { name: "viewer" },
        resource: { type: "report", id: "q3" },
        context: { network: "office" },
      };

      await expect(api.authorization.evaluate("rs_1", question)).resolves.toEqual(answer);
      expect(route(requests[0]!)).toBe("POST /api/v1/resource-servers/rs_1/authorization/evaluation");
      expect(await requests[0]!.json()).toEqual(question);
    });

    it("says it was never set up, that the server names no engine, and that the engine does not answer", async () => {
      const problem = (status: number, title: string, detail: string) =>
        json({ type: "about:blank", title, status, detail }, status);
      const answers = [
        problem(404, "Not Found", "The API has no store."),
        problem(409, "Conflict", "This server names no decision engine."),
        problem(503, "Service Unavailable", "The decision engine cannot answer now."),
      ];
      const { api } = server(() => answers.shift()!);

      await expect(api.authorization.get("rs_1")).rejects.toMatchObject({ kind: "not_found" });
      await expect(api.authorization.models("rs_1")).rejects.toMatchObject({
        kind: "conflict",
        message: "This server names no decision engine.",
      });
      await expect(api.authorization.evaluate("rs_1", {} as never)).rejects.toMatchObject({
        kind: "service_unavailable",
      });
    });

    it("points at what the engine refused in a model", async () => {
      const { api } = server(() =>
        json(
          {
            type: "about:blank",
            title: "Unprocessable Content",
            status: 422,
            detail: "The request is well formed, but a rule refuses it.",
            errors: [
              { pointer: "/model", detail: "The decision engine refused the model: invalid_authorization_model." },
            ],
          },
          422,
        ),
      );

      await expect(api.authorization.put("rs_1", { model: MODEL })).rejects.toMatchObject({
        kind: "invalid",
        fields: [{ pointer: "/model" }],
      });
    });
  });

  describe("client grants", () => {
    const grant = {
      client_id: "reporting-job",
      resource_server_id: "rs_A7d2Kq9Lm4Xp1Zt8",
      audience: "https://reports.example/api/",
      subject_type: "client",
      is_system: false,
      scopes: ["reports:read"],
      grantable: ["reports:read"],
      created_at: "2026-12-11T10:00:00Z",
      updated_at: "2026-12-11T10:00:00Z",
    };

    it("lists an application's grants and an API's, by the paths the contract names", async () => {
      const { requests, api } = server(() => json({ items: [grant], total: 1, page: 1, per_page: 100 }));

      const ofClient = await api.clientGrants.ofClient("reporting-job", { perPage: 100 });
      await api.clientGrants.onApi(grant.resource_server_id);

      expect(new URL(requests[0]!.url).pathname).toBe("/api/v1/clients/reporting-job/grants");
      expect(new URL(requests[0]!.url).search).toBe("?per_page=100");
      expect(new URL(requests[1]!.url).pathname).toBe(`/api/v1/resource-servers/${grant.resource_server_id}/grants`);
      expect(ofClient.items[0]?.audience).toBe("https://reports.example/api/");
    });

    it("sets a grant with a PUT of its scopes, and removes one with a DELETE", async () => {
      const { requests, api } = server((request) =>
        request.method === "PUT" ? json(grant) : new Response(null, { status: 204 }),
      );

      const set = await api.clientGrants.set("reporting-job", grant.resource_server_id, ["reports:read"]);
      await api.clientGrants.remove("reporting-job", grant.resource_server_id);

      const path = `/api/v1/clients/reporting-job/grants/${grant.resource_server_id}`;
      expect(requests[0]?.method).toBe("PUT");
      expect(new URL(requests[0]!.url).pathname).toBe(path);
      expect(await requests[0]?.json()).toEqual({ scopes: ["reports:read"] });
      expect(set.scopes).toEqual(["reports:read"]);
      expect(requests[1]?.method).toBe("DELETE");
      expect(new URL(requests[1]!.url).pathname).toBe(path);
    });

    it("reads and writes user grants under the paths the contract names for them", async () => {
      const userGrant = { ...grant, client_id: "reports-web", subject_type: "user" };
      const { requests, api } = server((request) =>
        request.method === "GET"
          ? json({ items: [userGrant], total: 1, page: 1, per_page: 50 })
          : request.method === "PUT"
            ? json(userGrant)
            : new Response(null, { status: 204 }),
      );

      const ofClient = await api.userGrants.ofClient("reports-web");
      await api.userGrants.onApi(grant.resource_server_id);
      const set = await api.userGrants.set("reports-web", grant.resource_server_id, ["reports:read"]);
      await api.userGrants.remove("reports-web", grant.resource_server_id);

      const path = `/api/v1/clients/reports-web/user-grants/${grant.resource_server_id}`;
      expect(requests.map((request) => [request.method, new URL(request.url).pathname])).toEqual([
        ["GET", "/api/v1/clients/reports-web/user-grants"],
        ["GET", `/api/v1/resource-servers/${grant.resource_server_id}/user-grants`],
        ["PUT", path],
        ["DELETE", path],
      ]);
      expect(await requests[2]?.json()).toEqual({ scopes: ["reports:read"] });
      expect(ofClient.items[0]?.subject_type).toBe("user");
      expect(set.subject_type).toBe("user");
    });

    it("says why a system API is refused, and names the scope a missing grant needs", async () => {
      const shell = "The system API 'https://management.clavia.test/api/v1/' is granted from the shell only.";
      const { api } = server(() => json({ type: "about:blank", title: "Conflict", status: 409, detail: shell }, 409));

      await expect(api.clientGrants.set("reporting-job", "rs_0000000000000000", [])).rejects.toMatchObject({
        kind: "conflict",
        message: shell,
      });
    });

    it("passes on a refusal no scope would lift, with what Clavia says", async () => {
      const detail = "Client grants are written by a person, through an application they signed in to.";
      const { api } = server(
        () =>
          new Response(JSON.stringify({ type: "about:blank", title: "Forbidden", status: 403, detail }), {
            status: 403,
            headers: { "Content-Type": "application/problem+json" },
          }),
      );

      await expect(api.clientGrants.remove("reporting-job", "rs_0000000000000000")).rejects.toMatchObject({
        kind: "forbidden",
        message: detail,
        scope: null,
      });
    });
  });
});
