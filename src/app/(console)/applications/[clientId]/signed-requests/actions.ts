"use server";

import { refresh } from "next/cache";
import { z } from "zod";

import {
  readPastedKeys,
  REQUEST_OBJECT_ALGORITHMS,
  REQUEST_OBJECT_CONTENT_ENCRYPTIONS,
  REQUEST_OBJECT_ENCRYPTION_ALGORITHMS,
} from "@/core/client-keys";
import { type ActionState, parse, perform } from "@/server/actions";
import { config } from "@/server/config";

/**
 * Where the application's public keys are (Clavia's signed authorization requests): registered here (`jwks`),
 * published at a URL (`jwks_uri`), or none. Setting one removes the other, as Clavia does. A pasted private key is
 * refused before anything is sent.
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

const requestsSchema = z
  .object({
    require_signed_request_object: z.boolean(),
    request_object_signing_alg: z
      .enum(["any", ...REQUEST_OBJECT_ALGORITHMS], "Choose an algorithm.")
      .transform((value) => (value === "any" ? null : value)),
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

/**
 * What Clavia requires of the application's request objects and accepts: whether it must sign every authorization
 * request, the one algorithm it signs with, and how it encrypts them, when it declared that. Clavia then refuses an
 * unsigned request, one signed another way, and one encrypted another way.
 */
export async function saveRequests(clientId: string, _: ActionState, form: FormData): Promise<ActionState> {
  const parsed = parse(requestsSchema, {
    // The dashboard's own sign-in does not sign its requests: requiring it would lock every operator out.
    require_signed_request_object:
      clientId === config().clientId ? false : form.get("require_signed_request_object") === "on",
    request_object_signing_alg: form.get("request_object_signing_alg"),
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

    return parsed.data.require_signed_request_object
      ? "Saved. It must sign every authorization request now."
      : "Requests saved.";
  });
}

function refused(field: string, message: string): ActionState {
  return { status: "error", message, fields: { [field]: message }, at: Date.now() };
}
