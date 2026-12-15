import { daysUntil, formatDate, inDays, tokenState } from "@/core/connections";
import { signingPosture, spanWords } from "@/core/keys";
import type {
  Client,
  MfaPolicy,
  PasswordScreening,
  ProvisioningToken,
  SigningKey,
  Webhook,
} from "@/core/management/schemas";
import { signInMethod } from "@/core/sign-in-method";

/**
 * The overview's security posture: one line per thing Clavia's Management API reports that an operator should either
 * act on or know is in place. Each line is worked out from what the API reports, never guessed: a setting the API does
 * not expose (most `CLAVIA_*` variables) has no line.
 */

/** A line's state: the design system's states, less "cannot be undone", which belongs to dialogs. */
export type PostureState = "attention" | "recommended" | "in-place";

/** Where the one thing to do is done: a link to the page that does it. */
export type PostureAction = Readonly<{ label: string; href: string }>;

export type PostureLine = Readonly<{
  /** Stable among the lines of one render, for React. */
  key: string;
  state: PostureState;
  title: string;
  body: string;
  action: PostureAction | null;
}>;

/** What each check needs the operator's token to carry, in the order the lines are listed. */
export const POSTURE_SCOPES = {
  provisioning: "read:provisioning_tokens",
  webhooks: "read:webhooks",
  signingKeys: "read:signing_keys",
  operators: "read:resource_servers",
  passwords: "read:connections",
  pkce: "read:clients",
} as const;

export type PostureCheckName = keyof typeof POSTURE_SCOPES;

/** The attention lines first, then the recommendations, then what is in place; the checks' order within each. */
export function sortedLines(lines: readonly PostureLine[]): PostureLine[] {
  const rank: Record<PostureState, number> = { attention: 0, recommended: 1, "in-place": 2 };

  return [...lines].sort((a, b) => rank[a.state] - rank[b.state]);
}

/**
 * Each active provisioning token Clavia flags as expiring within thirty days (`expiring_soon`) is a line to act on:
 * once it expires, the directory holding it can no longer create, change or deactivate anyone. With active tokens and
 * none of them expiring, one line says so; with no active token there is nothing to check.
 */
export function provisioningLines(
  tokens: readonly Pick<
    ProvisioningToken,
    "id" | "connection" | "description" | "state" | "expiring_soon" | "expires_at"
  >[],
  now: number,
): PostureLine[] {
  const active = tokens.filter((token) => token.state === "active");
  if (active.length === 0) return [];
  const expiring = active
    .filter((token) => tokenState(token) === "expires-soon")
    .sort((a, b) => Date.parse(a.expires_at) - Date.parse(b.expires_at));
  if (expiring.length === 0) {
    return [
      {
        key: "provisioning",
        state: "in-place",
        title: "No provisioning token expires within thirty days",
        body: `${active.length === 1 ? "The directory's token is" : `The ${active.length} directories' tokens are`} good for more than a month.`,
        action: null,
      },
    ];
  }

  return expiring.map((token) => ({
    key: `provisioning:${token.id}`,
    state: "attention",
    title: `The provisioning token “${token.description}” for ${token.connection} expires ${inDays(daysUntil(token.expires_at, now))}`,
    body: `On ${formatDate(token.expires_at)} the directory holding it can no longer create, change or deactivate people. Issue a new token and give it to the directory before then.`,
    action: { label: "Issue a new token", href: `/connections/${encodeURIComponent(token.connection)}/provisioning` },
  }));
}

/** A webhook as a sentence names it: its description, or its receiver's host when it has none. */
export function webhookName(webhook: Pick<Webhook, "description" | "url">): string {
  if (webhook.description.trim() !== "") return webhook.description.trim();
  try {
    return new URL(webhook.url).host;
  } catch {
    return webhook.url;
  }
}

/**
 * Each webhook whose receiver keeps failing is a line to act on: one still on whose first failure is on record
 * (`failing_since`), and one Clavia switched off after five days of failures (`disabled_reason: failing`). An
 * operator's own switch-off is a choice, not a fault. With webhooks and none failing, one line says so.
 */
export function webhookLines(
  webhooks: readonly (Pick<Webhook, "id" | "description" | "url" | "is_enabled" | "disabled_reason" | "failing_since"> &
    Partial<Pick<Webhook, "disabled_at">>)[],
  now: number,
): PostureLine[] {
  if (webhooks.length === 0) return [];
  const lines = webhooks.flatMap((webhook): PostureLine[] => {
    const name = webhookName(webhook);
    const page = `/webhooks/${encodeURIComponent(webhook.id)}`;
    if (webhook.is_enabled && webhook.failing_since !== null) {
      return [
        {
          key: `webhook:${webhook.id}`,
          state: "attention",
          title: `The webhook “${name}” has been failing for ${spanWords(now - Date.parse(webhook.failing_since))}`,
          body: "Its receiver has not taken a delivery since the first failure. Clavia keeps the events and retries them, and switches a webhook off after five days of failures.",
          action: { label: "See deliveries", href: `${page}/deliveries` },
        },
      ];
    }
    if (!webhook.is_enabled && webhook.disabled_reason === "failing") {
      // How long ago, where Clavia says (0.15, `disabled_at`); an older Clavia, or an unknown instant, says nothing.
      const offSince = webhook.disabled_at ?? null;
      const ago = offSince === null ? "" : ` ${spanWords(now - Date.parse(offSince))} ago`;
      return [
        {
          key: `webhook:${webhook.id}`,
          state: "attention",
          title: `Clavia switched off the webhook “${name}”${ago}`,
          body: "Its receiver failed for five days. No event is sent to it until it is switched back on, once the receiver answers again.",
          action: { label: "Open the webhook", href: page },
        },
      ];
    }
    return [];
  });

  return lines.length > 0
    ? lines
    : [
        {
          key: "webhooks",
          state: "in-place",
          title: "Every webhook delivers",
          body: "No receiver is failing, and Clavia has switched none off.",
          action: null,
        },
      ];
}

/**
 * The signing keys' rotation, as the Keys page says it (`signingPosture`): a next key published long enough is in
 * place; a young one, or none, needs attention. With no active key, Clavia signs nothing at all.
 */
export function signingKeyLines(
  keys: readonly Pick<SigningKey, "status" | "created_at">[],
  now: number,
): PostureLine[] {
  const action = { label: "Open the keys", href: "/keys" };
  if (!keys.some((key) => key.status === "active")) {
    return [
      {
        key: "signing-keys",
        state: "attention",
        title: "There is no signing key",
        body: "Clavia signs nothing until there is one: every sign-in that needs a token fails. Run bin/clavia keys:generate on the server.",
        action,
      },
    ];
  }
  const posture = signingPosture(keys, now);
  if (posture === null) return [];

  return [{ key: "signing-keys", state: posture.state, title: posture.title, body: posture.body, action }];
}

/**
 * Whether the Management API asks operators for more than a password (its `mfa_policy`): a token that came from a
 * weaker sign-in is refused (RFC 9470), so with `required` or `phishing_resistant` every operator's token comes from a
 * second factor or a passkey. `amr` is how this operator signed in, said beside it.
 */
export function operatorLines(
  managementApi: Readonly<{ id: string; mfaPolicy: MfaPolicy }>,
  amr: readonly string[],
): PostureLine[] {
  const method = signInMethod(amr);
  const yours = method === null ? "" : ` You signed in with ${method}.`;
  const href = `/apis/${encodeURIComponent(managementApi.id)}`;

  switch (managementApi.mfaPolicy) {
    case "phishing_resistant":
      return [
        {
          key: "operators",
          state: "in-place",
          title: "Operators must sign in with a passkey",
          body: `Every Management API token comes from a phishing-resistant sign-in.${yours}`,
          action: null,
        },
      ];
    case "required":
      return [
        {
          key: "operators",
          state: "in-place",
          title: "Operators must sign in with a second factor",
          body: `Every Management API token comes from a multi-factor sign-in.${yours}`,
          action: null,
        },
      ];
    default:
      return [
        {
          key: "operators",
          state: "recommended",
          title: "Operators may sign in with a password alone",
          body: `A Management API token can come from a one-factor sign-in, so a stolen password is enough to administer Clavia.${yours} Ask for a second factor in the Management API's sign-in strength.`,
          action: { label: "Open the Management API", href },
        },
      ];
  }
}

/**
 * Whether a new password is screened against breached passwords (`CLAVIA_BREACHED_PASSWORD_CHECK`, which the
 * Management API reports): with it, Clavia asks Have I Been Pwned's Pwned Passwords by k-anonymity at sign-up, at a
 * reset and through the Management API, and refuses one found there (NIST SP 800-63B §5.1.1.2). It is off by default,
 * and set on the server, so the line has no action.
 */
export function passwordScreeningLines(screening: PasswordScreening): PostureLine[] {
  return [
    screening.breached_password_check
      ? {
          key: "passwords",
          state: "in-place",
          title: "Breached passwords are refused",
          body: "A new password found in Have I Been Pwned's Pwned Passwords is refused at sign-up, at a reset and through the Management API.",
          action: null,
        }
      : {
          key: "passwords",
          state: "recommended",
          title: "Breached-password screening is off",
          body: "A password already exposed in a breach is accepted at sign-up and at a reset. Turn on CLAVIA_BREACHED_PASSWORD_CHECK on the server: Clavia then asks Have I Been Pwned, without sending the password, and refuses one found there.",
          action: null,
        },
  ];
}

/**
 * Whether every application keeps PKCE: Clavia lets only a confidential application leave it out of an OpenID Connect
 * request carrying a nonce (`require_pkce: false`, OAuth 2.1 §7.5.1), and recommends against it. `read` of `total` were
 * read: past that the line says how many it covers.
 */
export function pkceLines(
  clients: readonly Pick<Client, "client_id" | "name" | "require_pkce">[],
  total: number,
): PostureLine[] {
  const exempt = clients.filter((client) => !client.require_pkce);
  const covered = total > clients.length ? ` Of the first ${clients.length} of ${total} applications.` : "";
  if (exempt.length === 0) {
    return [
      {
        key: "pkce",
        state: "in-place",
        title: "Every application uses PKCE",
        body: `No application is exempt: an authorization code cannot be redeemed without its verifier.${covered}`,
        action: null,
      },
    ];
  }
  const names = exempt.slice(0, 3).map((client) => client.name);
  const more = exempt.length > names.length ? ` and ${exempt.length - names.length} more` : "";
  const [first] = exempt;

  return [
    {
      key: "pkce",
      state: "recommended",
      title:
        exempt.length === 1
          ? `${first?.name ?? "An application"} may leave PKCE out`
          : `${exempt.length} applications may leave PKCE out`,
      body: `${names.join(", ")}${more} may redeem a code without its verifier, when the request carries a nonce. Turn Require PKCE back on unless the application cannot send it.${covered}`,
      action:
        first === undefined
          ? null
          : {
              label: `Open ${exempt.length === 1 ? first.name : names[0]}`,
              href: `/applications/${encodeURIComponent(first.client_id)}`,
            },
    },
  ];
}

/** The lede under the greeting: how many lines need attention, or that none does. */
export function postureSummary(lines: readonly PostureLine[]): string {
  const count = lines.filter((line) => line.state === "attention").length;
  if (count === 0) return "Nothing needs your attention.";

  return count === 1 ? "One thing needs your attention." : `${count} things need your attention.`;
}
