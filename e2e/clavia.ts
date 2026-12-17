import { createHash, randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";

import { type APIRequestContext, request } from "@playwright/test";

import type { Operator } from "./support";

/** The origin of the dashboard, which is also Clavia's `management.` host. */
const MANAGEMENT = new URL(process.env.E2E_DASHBOARD_URL ?? "https://management.clavia.test/dashboard").origin;
const AUTH = process.env.E2E_CLAVIA_AUTH ?? MANAGEMENT.replace("//management.", "//auth.");

/** Where the code-flow applications the tests make say they receive their answers; nothing listens there. */
const WEB_REDIRECT = "https://app.e2e.test/callback";

/** The file `seed-dev` wrote what it printed to: clavia's `test/e2e/up.sh` leaves it in `.work/seed.txt`. */
export const SEED = process.env.E2E_CLAVIA_SEED;

/**
 * The bootstrap client of a tenant `seed-dev` made, `id:secret`, from `tenants.txt` beside the seed output
 * (`Created tenant acme at …; bootstrap client …, secret … (shown this once)`); the last made, or null.
 */
function bootstrapClient(tenant: string): string | null {
  if (!SEED) return null;
  let tenants: string;
  try {
    tenants = readFileSync(join(dirname(SEED), "tenants.txt"), "utf8");
  } catch {
    return null;
  }
  const line =
    tenants
      .split("\n")
      .filter((entry) => entry.startsWith(`Created tenant ${tenant} at `))
      .at(-1) ?? "";
  const found = /; bootstrap client ([^,]+), secret (\S+) /.exec(line);

  return found === null ? null : `${found[1]}:${found[2]}`;
}

/**
 * Clavia's Management API, as the machine client `seed-dev` made calls it: for what a test must arrange or
 * undo without a screen (an operator of its own, a session ended from elsewhere). What the test is about
 * still goes through the dashboard.
 */
export class Management {
  private constructor(
    private readonly http: APIRequestContext,
    private readonly token: string,
    /** The tenant's management origin: `https://management.{tenant}.clavia.test`, or the system tenant's. */
    readonly management: string,
    /** Its issuer. */
    readonly auth: string,
  ) {}

  /**
   * As the machine client `seed-dev` made in the system tenant; or, given a `tenant` `seed-dev` made (`acme`), as that
   * tenant's bootstrap client, which `up.sh` keeps beside the seed output (`tenants.txt`).
   */
  static async connect(tenant?: string): Promise<Management> {
    if (!SEED) throw new Error("E2E_CLAVIA_SEED names the file `seed-dev` printed to, for the machine client.");
    const management =
      tenant === undefined ? MANAGEMENT : MANAGEMENT.replace("//management.", `//management.${tenant}.`);
    const auth = tenant === undefined ? AUTH : AUTH.replace("//auth.", `//auth.${tenant}.`);
    const credentials =
      tenant === undefined ? /-u '([^']+)'/.exec(readFileSync(SEED, "utf8"))?.[1] : bootstrapClient(tenant);
    if (!credentials) throw new Error(`No client for ${tenant ?? "the system tenant"} beside ${SEED}.`);

    const http = await request.newContext({ ignoreHTTPSErrors: true });
    const response = await http.post(`${auth}/oauth2/token`, {
      headers: { Authorization: `Basic ${Buffer.from(credentials).toString("base64")}` },
      form: { grant_type: "client_credentials", audience: `${management}/api/v1/` },
    });
    if (!response.ok()) throw new Error(`The machine client got ${response.status()}: ${await response.text()}`);
    const { access_token: token } = (await response.json()) as { access_token: string };

    return new Management(http, token, management, auth);
  }

  /**
   * An operator of their own under a name no other test uses: with every permission (the Administrator role),
   * or, given `permissions`, only those, from a role made for them (`roleId`, to delete after the operator).
   */
  async createOperator(
    options: { permissions?: readonly string[] } = {},
  ): Promise<Operator & { id: string; roleId?: string }> {
    const email = `e2e-${Math.random().toString(36).slice(2, 10)}@clavia.test`;
    const password = `pw-${Math.random().toString(36).slice(2, 18)}`;
    const { id } = await this.call<{ id: string }>("POST", "/users", {
      email,
      password,
      email_verified: true,
    });

    if (options.permissions !== undefined) {
      const api = await this.managementApi();
      const role = await this.call<{ id: string }>("POST", "/roles", {
        name: `e2e-${Math.random().toString(36).slice(2, 10)}`,
        description: "Made by an end-to-end test.",
        provisionable: false,
        permissions: options.permissions.map((value) => ({ resource_server_id: api.id, value })),
      });
      await this.call("POST", `/roles/${role.id}/users`, { user_ids: [id] });

      return { id, email, password, roleId: role.id };
    }

    const roles = await this.call<{ items: { id: string; name: string }[] }>("GET", "/roles?per_page=100");
    const administrator = roles.items.find((role) => role.name === "Administrator");
    if (!administrator) throw new Error("There is no Administrator role: was the stack seeded?");
    await this.call("POST", `/roles/${administrator.id}/users`, { user_ids: [id] });

    return { id, email, password };
  }

  /**
   * Whether signing in to the Management API, which is to say to the dashboard, takes a second factor. It is
   * `required` in a stack as `seed-dev` leaves it, and it is for everyone: a test that changes it puts it back,
   * and runs when no other test does.
   */
  async setMfaPolicy(policy: "optional" | "required" | "phishing_resistant"): Promise<void> {
    const api = await this.managementApi();
    await this.call("PATCH", `/resource-servers/${api.id}`, { mfa_policy: policy });
  }

  /** Whether a connection (a pool, or the `email` one) offers a passkey after sign-in: for everyone, so put back. */
  async setOfferPasskeys(connection: string, offer: boolean): Promise<void> {
    await this.call("PATCH", `/connections/${connection}`, { offer_passkeys: offer });
  }

  /**
   * An application that registers itself with no initial access token (RFC 7591), as software Clavia has never
   * seen does once registration is open (clavia's test/e2e stack opens it): its id and name.
   */
  async registerOpenly(): Promise<{ clientId: string; name: string }> {
    const name = `e2e unvetted ${Math.random().toString(36).slice(2, 10)}`;
    const response = await this.http.post(`${this.auth}/oauth2/register`, {
      data: {
        client_name: name,
        redirect_uris: ["https://unvetted.example/callback"],
        grant_types: ["authorization_code"],
        response_types: ["code"],
        token_endpoint_auth_method: "none",
      },
    });
    if (!response.ok()) throw new Error(`Registering with no token: ${response.status()} ${await response.text()}`);
    const { client_id: clientId } = (await response.json()) as { client_id: string };

    return { clientId, name };
  }

  /** The id of the Management API, the server's own API. */
  async managementApiId(): Promise<string> {
    return (await this.managementApi()).id;
  }

  async deleteClient(clientId: string): Promise<void> {
    await this.call("DELETE", `/clients/${clientId}`);
  }

  /** How many passkeys somebody holds. */
  async passkeyCount(userId: string): Promise<number> {
    const passkeys = await this.call<unknown[] | { items: unknown[] }>("GET", `/users/${userId}/passkeys`);

    return Array.isArray(passkeys) ? passkeys.length : passkeys.items.length;
  }

  /** What Clavia holds of an account that its creation decides. */
  async user(userId: string): Promise<{ email: string; has_password: boolean; email_verified: boolean }> {
    return this.call("GET", `/users/${userId}`);
  }

  /** `count` people, under names no other test uses, each with an address and nothing else: their ids. */
  async createUsers(count: number): Promise<string[]> {
    const run = Math.random().toString(36).slice(2, 10);
    const ids: string[] = [];
    // A few at a time: quick, and no burst for Clavia to refuse.
    for (let start = 0; start < count; start += 10) {
      const batch = Array.from({ length: Math.min(10, count - start) }, (_, offset) => start + offset);
      const made = await Promise.all(
        batch.map((n) => this.call<{ id: string }>("POST", "/users", { email: `e2e-${run}-${n}@clavia.test` })),
      );
      ids.push(...made.map(({ id }) => id));
    }

    return ids;
  }

  async deleteUsers(userIds: readonly string[]): Promise<void> {
    for (let start = 0; start < userIds.length; start += 10) {
      await Promise.all(userIds.slice(start, start + 10).map((id) => this.deleteUser(id)));
    }
  }

  /** A role with no permissions, for a test that wants an event of another kind: its id. */
  async createRole(): Promise<string> {
    const { id } = await this.call<{ id: string }>("POST", "/roles", {
      name: `e2e-${Math.random().toString(36).slice(2, 10)}`,
      description: "Made by an end-to-end test.",
      provisionable: false,
    });

    return id;
  }

  /** A role under a name no other test uses, granting these permissions of an API, given to these people: its id and name. */
  async createRoleOn(
    apiId: string,
    permissions: readonly string[],
    userIds: readonly string[],
  ): Promise<{ id: string; name: string }> {
    const name = `e2e-${Math.random().toString(36).slice(2, 10)}`;
    const { id } = await this.call<{ id: string }>("POST", "/roles", {
      name,
      description: "Made by an end-to-end test.",
      provisionable: false,
      permissions: permissions.map((value) => ({ resource_server_id: apiId, value })),
    });
    if (userIds.length > 0) await this.call("POST", `/roles/${id}/users`, { user_ids: [...userIds] });

    return { id, name };
  }

  /** Signs a person out of Clavia everywhere, and has it tell the applications they signed in to. */
  async endSessions(userId: string): Promise<void> {
    await this.call("DELETE", `/users/${userId}/sessions`);
  }

  async deleteUser(userId: string): Promise<void> {
    await this.call("DELETE", `/users/${userId}`);
  }

  async deleteWebhook(webhookId: string): Promise<void> {
    await this.call("DELETE", `/webhooks/${webhookId}`);
  }

  async deleteCustomDomain(customDomainId: string): Promise<void> {
    await this.call("DELETE", `/custom-domains/${customDomainId}`);
  }

  /** A tenant and everything of it: the system tenant's Management API alone does it. */
  async deleteTenant(tenantId: string): Promise<void> {
    await this.call("DELETE", `/tenants/${tenantId}?confirm=delete`);
  }

  /** An API of its own, under a name no other test uses: its id. */
  async createApi(permissions: readonly string[] = []): Promise<string> {
    return (await this.createApiNamed(permissions)).id;
  }

  /**
   * An API under a name no other test uses, with these permissions: its id, name and identifier. It enforces roles only
   * when asked, as Clavia's default is.
   */
  async createApiNamed(
    permissions: readonly string[] = [],
    options: { enforceRoles?: boolean } = {},
  ): Promise<{ id: string; name: string; identifier: string }> {
    const run = Math.random().toString(36).slice(2, 10);
    const name = `e2e API ${run}`;
    const identifier = `https://e2e-${run}.clavia.test/`;
    const { id } = await this.call<{ id: string }>("POST", "/resource-servers", {
      name,
      identifier,
      permissions: permissions.map((value) => ({ value, description: "" })),
      access_token_format: "opaque",
      enforce_policies: options.enforceRoles ?? false,
    });

    return { id, name, identifier };
  }

  /** A machine-to-machine application under a name no other test uses: its client ID and secret, shown once. */
  async createMachineClient(): Promise<{ clientId: string; secret: string; name: string }> {
    const name = `e2e job ${Math.random().toString(36).slice(2, 10)}`;
    const created = await this.call<{ client_id: string; client_secret: string | null }>("POST", "/clients", {
      name,
      client_type: "confidential",
      grant_types: ["client_credentials"],
      response_types: [],
    });
    if (created.client_secret === null) throw new Error("Clavia gave the machine client no secret.");

    return { clientId: created.client_id, secret: created.client_secret, name };
  }

  /** What Clavia answers a machine client asking for a token for an API, as itself: a scope, or an error. */
  async machineToken(
    client: { clientId: string; secret: string },
    audience: string,
  ): Promise<{ scope?: string; error?: string }> {
    const response = await this.http.post(`${this.auth}/oauth2/token`, {
      headers: { Authorization: `Basic ${Buffer.from(`${client.clientId}:${client.secret}`).toString("base64")}` },
      form: { grant_type: "client_credentials", audience },
    });

    return (await response.json()) as { scope?: string; error?: string };
  }

  /** A public application of the code flow, acting for people: what a user grant is about. */
  async createWebClient(): Promise<{ clientId: string; name: string }> {
    const name = `e2e web ${Math.random().toString(36).slice(2, 10)}`;
    const created = await this.call<{ client_id: string }>("POST", "/clients", {
      name,
      client_type: "public",
      token_endpoint_auth_method: "none",
      redirect_uris: [WEB_REDIRECT],
      grant_types: ["authorization_code"],
      response_types: ["code"],
    });

    return { clientId: created.client_id, name };
  }

  /** Replaces the sign-in methods an application offers, by their names. */
  async setConnections(clientId: string, connections: readonly string[]): Promise<void> {
    await this.call("PUT", `/clients/${encodeURIComponent(clientId)}/connections`, { connections });
  }

  /** What Clavia keeps of an application's keys and signed requests. */
  async keysOf(clientId: string): Promise<{
    jwks: { keys: { kid?: string }[] } | null;
    jwks_uri: string | null;
    require_signed_request_object: boolean;
    request_object_encryption_alg: string | null;
    request_object_encryption_enc: string | null;
  }> {
    return this.call("GET", `/clients/${encodeURIComponent(clientId)}`);
  }

  /**
   * The error Clavia sends back to an application asking for a person's token for an API, before anyone signs in;
   * null when it goes on to the sign-in instead.
   */
  async authorizationRefusal(clientId: string, audience: string, scope: string): Promise<string | null> {
    const challenge = createHash("sha256").update(randomBytes(32).toString("base64url")).digest("base64url");
    const response = await this.http.get(`${this.auth}/oauth2/authorize`, {
      params: {
        response_type: "code",
        client_id: clientId,
        redirect_uri: WEB_REDIRECT,
        scope,
        audience,
        state: "e2e",
        code_challenge: challenge,
        code_challenge_method: "S256",
      },
      maxRedirects: 0,
    });
    const location = response.headers()["location"] ?? "";

    return location.startsWith(WEB_REDIRECT) ? new URL(location).searchParams.get("error") : null;
  }

  /** Deleting an API deletes its store in the decision engine too. */
  async deleteApi(apiId: string): Promise<void> {
    await this.call("DELETE", `/resource-servers/${apiId}`);
  }

  /** The tenant's look back to Clavia's own: every value cleared, its logo and its stylesheet removed. */
  async resetBranding(): Promise<void> {
    await this.call("PATCH", "/branding", {
      display_name: null,
      accent_color: null,
      page_background: { light: null, dark: null },
    });
    await this.call("DELETE", "/branding/logo").catch(() => undefined);
    await this.call("DELETE", "/branding/css").catch(() => undefined);
  }

  async deleteOrganization(organizationId: string): Promise<void> {
    await this.call("DELETE", `/organizations/${organizationId}`);
  }

  async roleName(roleId: string): Promise<string> {
    return (await this.call<{ name: string }>("GET", `/roles/${roleId}`)).name;
  }

  async deleteRole(roleId: string): Promise<void> {
    await this.call("DELETE", `/roles/${roleId}`);
  }

  async dispose(): Promise<void> {
    await this.http.dispose();
  }

  /** The Management API, which Clavia lists among its APIs: where permissions such as `read:users` are defined. */
  private async managementApi(): Promise<{ id: string }> {
    const servers = await this.call<{ items: { id: string; identifier: string }[] }>(
      "GET",
      "/resource-servers?per_page=100",
    );
    const api = servers.items.find((server) => server.identifier === `${this.management}/api/v1/`);
    if (!api) throw new Error("Clavia does not list the Management API among its APIs.");

    return api;
  }

  private async call<T = undefined>(method: string, path: string, body?: object): Promise<T> {
    const response = await this.http.fetch(`${this.management}/api/v1${path}`, {
      method,
      headers: { Authorization: `Bearer ${this.token}` },
      ...(body === undefined ? {} : { data: body }),
    });
    if (!response.ok()) throw new Error(`${method} ${path}: ${response.status()} ${await response.text()}`);

    return (response.status() === 204 ? undefined : await response.json()) as T;
  }
}
