"use server";

import type { Route } from "next";
import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import type { ApplicationClaimMapping, GrantType } from "@/core/management/schemas";
import { ACCENT_COLOR, LOGO_MAX_BYTES, LOGO_TYPES } from "@/core/branding";
import {
  readPastedKeys,
  REQUEST_OBJECT_ALGORITHMS,
  REQUEST_OBJECT_CONTENT_ENCRYPTIONS,
  REQUEST_OBJECT_ENCRYPTION_ALGORITHMS,
} from "@/core/client-keys";
import { MFA_POLICIES } from "@/core/mfa-policy";
import { type ActionState, parse, perform } from "@/server/actions";
import { saveClaims } from "@/server/claims";
import { config } from "@/server/config";

import { GRANTS, KIND_NAMES, KINDS } from "./kinds";

/** A created or rotated application's credentials, handed to the form once: its name, its ID and its secret. */
export type CredentialsState = ActionState & {
  readonly credentials?: { clientId: string; name: string; secret: string | null };
};

const lines = z
  .string()
  .transform((value) =>
    value
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter((line) => line !== ""),
  )
  .pipe(z.array(z.url("Each line must be a URL.")).max(20, "At most 20."));

/** Clavia's own bound on a name (120 bytes): a longer one is refused before it is sent. */
const name = z
  .string()
  .trim()
  .min(1, "Give it a name.")
  .refine((value) => new TextEncoder().encode(value).length <= 120, "At most 120 bytes.");

const createSchema = z.object({
  name,
  kind: z.enum(KIND_NAMES, "Choose what kind of application it is."),
  redirect_uris: lines,
  is_first_party: z.boolean(),
});

/**
 * Register an application from one of the kinds. One that has nothing to show once (a public one) opens at once; a
 * confidential one's secret comes back to the form, to be shown once, then the form opens it.
 */
export async function createApplication(_: CredentialsState, form: FormData): Promise<CredentialsState> {
  const parsed = parse(createSchema, {
    name: form.get("name") ?? "",
    kind: form.get("kind"),
    redirect_uris: form.get("redirect_uris") ?? "",
    is_first_party: form.get("is_first_party") === "on",
  });
  if (!parsed.ok) {
    return parsed.state;
  }
  const { kind, redirect_uris, is_first_party } = parsed.data;
  const preset = KINDS[kind];
  const grants: readonly GrantType[] = preset.grants;
  let credentials: { clientId: string; name: string; secret: string | null } | undefined;
  const state = await perform(async ({ api }) => {
    const created = await api.clients.create({
      name: parsed.data.name,
      client_type: preset.type,
      token_endpoint_auth_method: preset.authMethod,
      grant_types: [...grants],
      response_types: grants.includes("authorization_code") ? ["code"] : [],
      redirect_uris: preset.redirects ? redirect_uris : [],
      is_first_party,
    });
    credentials = { clientId: created.client_id, name: created.name, secret: created.client_secret };

    return `Created ${created.name}.`;
  });
  if (credentials !== undefined && credentials.secret === null) {
    // Nothing to show once: go straight to it.
    redirect(`/applications/${encodeURIComponent(credentials.clientId)}` as Route);
  }

  return { ...state, ...(credentials !== undefined ? { credentials } : {}) };
}

/**
 * The settings an operator changes on the Settings tab, each optional: the tab sends only what changed, and Clavia
 * (a PATCH) keeps the rest. Clavia decides whether the whole still makes sense (a code flow needs a redirect URI, a
 * refresh token needs a person's grant…) and its refusal points at the field.
 */
const settingsSchema = z
  .strictObject({
    name,
    token_endpoint_auth_method: z.enum(["client_secret_basic", "client_secret_post"]),
    redirect_uris: z.array(z.url("Each line must be a URL.")).max(20, "At most 20."),
    post_logout_redirect_uris: z.array(z.url("Each line must be a URL.")).max(20, "At most 20."),
    grant_types: z.array(z.enum(GRANTS)),
    backchannel_logout_uri: z.url("Enter an https URL.").nullable(),
    backchannel_logout_session_required: z.boolean(),
    require_pkce: z.boolean(),
    mfa_policy: z.enum(MFA_POLICIES, "Choose how strong a sign-in must be."),
    dpop_bound_access_tokens: z.boolean(),
    require_pushed_authorization_requests: z.boolean(),
  })
  .partial();

/**
 * Save the Settings tab's changes, as one change. The dashboard sends no DPoP proofs: requiring them of its own
 * application would lock every operator out, so that is refused here whatever the page sent.
 */
export async function saveApplicationSettings(clientId: string, changes: unknown): Promise<ActionState> {
  const parsed = parse(settingsSchema, changes);
  if (!parsed.ok) {
    return parsed.state;
  }
  const settings = parsed.data;
  if (clientId === config().clientId && settings.dpop_bound_access_tokens === true) {
    return refused(
      "dpop_bound_access_tokens",
      "This is the dashboard's own application. It sends no DPoP proofs, so requiring them would lock every operator out.",
    );
  }

  return perform(async ({ api }) => {
    await api.clients.update(clientId, {
      ...settings,
      // The code response type goes with the code grant: one issues what the other redeems.
      ...(settings.grant_types !== undefined
        ? { response_types: settings.grant_types.includes("authorization_code") ? ["code"] : [] }
        : {}),
    });
    refresh();

    return "Settings saved.";
  });
}

/** A new client secret, shown once; the old one stops working at once. */
export async function rotateSecret(clientId: string): Promise<CredentialsState> {
  let credentials: { clientId: string; name: string; secret: string | null } | undefined;
  const state = await perform(async ({ api }) => {
    const rotated = await api.clients.rotateSecret(clientId);
    credentials = { clientId: rotated.client_id, name: rotated.name, secret: rotated.client_secret };

    return "Secret rotated. The old one no longer works.";
  });

  return { ...state, ...(credentials !== undefined ? { credentials } : {}) };
}

export async function replaceConnections(clientId: string, connections: string[]): Promise<ActionState> {
  const parsed = parse(z.array(z.string().min(1).max(64)).max(100), connections);
  if (!parsed.ok) {
    return parsed.state;
  }

  return perform(async ({ api }) => {
    await api.clients.replaceConnections(clientId, parsed.data);
    refresh();

    return "Connections saved.";
  });
}

export async function deleteApplication(clientId: string): Promise<ActionState> {
  const state = await perform(async ({ api }) => {
    await api.clients.delete(clientId);

    return "Application deleted.";
  });
  if (state.status === "success") {
    redirect("/applications");
  }

  return state;
}

/** Replace the application's custom claims with the editor's rows. */
export async function saveApplicationClaims(clientId: string, drafts: unknown): Promise<ActionState> {
  return saveClaims(drafts, true, (api, claims) =>
    api.clients.update(clientId, { claims: claims as ApplicationClaimMapping[] }),
  );
}

const accentSchema = z.object({
  accent_color: z
    .string()
    .trim()
    .transform((value) => (value === "" ? null : value.toLowerCase()))
    .refine((value) => value === null || ACCENT_COLOR.test(value), "A colour is # and six hexadecimal digits."),
});

/** The application's colour on its sign-in pages; an empty one gives them Clavia's back. */
export async function saveAccentColor(clientId: string, _: ActionState, form: FormData): Promise<ActionState> {
  const parsed = parse(accentSchema, { accent_color: form.get("accent_color") ?? "" });
  if (!parsed.ok) {
    return parsed.state;
  }

  return perform(async ({ api }) => {
    await api.clients.update(clientId, { accent_color: parsed.data.accent_color });
    refresh();

    return parsed.data.accent_color === null ? "Its pages use Clavia's colour again." : "Colour saved.";
  });
}

/**
 * The application's logo, uploaded as it is. What the browser says the file is only spares a round trip:
 * Clavia reads what it is from its content, and its refusal is the one shown.
 */
export async function uploadLogo(clientId: string, _: ActionState, form: FormData): Promise<ActionState> {
  const file = form.get("logo");
  if (!(file instanceof File) || file.size === 0) {
    return refused("logo", "Choose an image.");
  }
  if (!(LOGO_TYPES as readonly string[]).includes(file.type)) {
    return refused("logo", "A logo is a PNG, JPEG or WebP image.");
  }
  if (file.size > LOGO_MAX_BYTES) {
    return refused("logo", "A logo is at most 256 KiB.");
  }
  const bytes = await file.arrayBuffer();

  return perform(async ({ api }) => {
    await api.clients.setLogo(clientId, { type: file.type, bytes });
    refresh();

    return "Logo saved.";
  });
}

export async function removeLogo(clientId: string): Promise<ActionState> {
  return perform(async ({ api }) => {
    await api.clients.removeLogo(clientId);
    refresh();

    return "Its pages show Clavia's logo again.";
  });
}

/**
 * Where the application's public keys are (Clavia's signed authorization requests): registered here (`jwks`),
 * published at a URL (`jwks_uri`), or none. Setting one removes the other, as Clavia does. A pasted private
 * key is refused before anything is sent.
 */
export async function saveKeys(clientId: string, _: ActionState, form: FormData): Promise<ActionState> {
  const source = form.get("source");
  if (source === "none") {
    return perform(async ({ api }) => {
      await api.clients.update(clientId, { jwks: null, jwks_uri: null });
      refresh();

      return "Its keys are removed.";
    });
  }
  if (source === "url") {
    const url = String(form.get("jwks_uri") ?? "").trim();
    if (!/^https:\/\//.test(url)) {
      return refused("jwks_uri", "Enter the https URL where it publishes its keys.");
    }

    return perform(async ({ api }) => {
      await api.clients.update(clientId, { jwks_uri: url });
      refresh();

      return "Its keys are read from that URL now.";
    });
  }
  const pasted = readPastedKeys(String(form.get("jwks") ?? ""));
  if (!pasted.ok) {
    return refused("jwks", pasted.message);
  }

  return perform(async ({ api }) => {
    await api.clients.update(clientId, { jwks: pasted.jwks });
    refresh();

    return pasted.jwks.keys.length === 1 ? "Key saved." : `${pasted.jwks.keys.length} keys saved.`;
  });
}

const signedRequestsSchema = z.object({
  request_object_signing_alg: z
    .enum(["any", ...REQUEST_OBJECT_ALGORITHMS], "Choose an algorithm.")
    .transform((value) => (value === "any" ? null : value)),
  require_signed_request_object: z.boolean(),
});

/** The one algorithm its request objects use, and whether it may send any request unsigned. */
export async function saveSignedRequests(clientId: string, _: ActionState, form: FormData): Promise<ActionState> {
  const parsed = parse(signedRequestsSchema, {
    request_object_signing_alg: form.get("request_object_signing_alg"),
    // The dashboard's own sign-in does not sign its requests: requiring it would lock every operator out.
    require_signed_request_object:
      clientId === config().clientId ? false : form.get("require_signed_request_object") === "on",
  });
  if (!parsed.ok) {
    return parsed.state;
  }

  return perform(async ({ api }) => {
    await api.clients.update(clientId, parsed.data);
    refresh();

    return parsed.data.require_signed_request_object
      ? "Saved. It must sign every authorization request now."
      : "Saved.";
  });
}

const requestEncryptionSchema = z
  .object({
    request_object_encryption_alg: z
      .enum(["any", ...REQUEST_OBJECT_ENCRYPTION_ALGORITHMS], "Choose an algorithm.")
      .transform((value) => (value === "any" ? null : value)),
    request_object_encryption_enc: z
      .enum(["default", ...REQUEST_OBJECT_CONTENT_ENCRYPTIONS], "Choose a content encryption.")
      .transform((value) => (value === "default" ? null : value)),
  })
  // OpenID Connect Dynamic Client Registration §2: a content encryption goes with an algorithm. Clavia refuses it too.
  .refine((value) => value.request_object_encryption_enc === null || value.request_object_encryption_alg !== null, {
    path: ["request_object_encryption_enc"],
    message: "Choose an algorithm first: a content encryption goes with one.",
  });

/** What it encrypts its requests with: Clavia then refuses an encrypted request made any other way. */
export async function saveRequestEncryption(clientId: string, _: ActionState, form: FormData): Promise<ActionState> {
  const parsed = parse(requestEncryptionSchema, {
    request_object_encryption_alg: form.get("request_object_encryption_alg"),
    // A disabled select sends nothing: no algorithm, so no content encryption either.
    request_object_encryption_enc: form.get("request_object_encryption_enc") ?? "default",
  });
  if (!parsed.ok) {
    return parsed.state;
  }

  return perform(async ({ api }) => {
    await api.clients.update(clientId, parsed.data);
    refresh();

    return parsed.data.request_object_encryption_alg === null
      ? "Saved. It may encrypt its requests any way Clavia accepts."
      : "Saved. An encrypted request made any other way is refused.";
  });
}

function refused(field: string, message: string): ActionState {
  return { status: "error", message, fields: { [field]: message }, at: Date.now() };
}
