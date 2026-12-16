"use server";

import { refresh } from "next/cache";
import { z } from "zod";

import {
  readPastedKeys,
  REQUEST_OBJECT_ALGORITHMS,
  REQUEST_OBJECT_CONTENT_ENCRYPTIONS,
  REQUEST_OBJECT_ENCRYPTION_ALGORITHMS,
} from "@/core/client-keys";
import { changedMeanwhile } from "@/core/changed-meanwhile";
import type { ClientUpdate } from "@/core/management/schemas";
import { type ActionState, parse, perform } from "@/server/actions";
import { site } from "@/server/site";

/**
 * Where the application's public keys are (Clavia's signed authorization requests): registered here (`jwks`),
 * published at a URL (`jwks_uri`), or none. Setting one removes the other, as Clavia does. A pasted private key is
 * refused before anything is sent. Only the keys are sent: Clavia keeps every other setting as it is.
 */
export async function saveKeys(clientId: string, _: ActionState, form: FormData): Promise<ActionState> {
  const source = form.get("source");
  let changes: ClientUpdate;
  let saved: string;
  if (source === "none") {
    changes = { jwks: null, jwks_uri: null };
    saved = "Its keys are removed.";
  } else if (source === "url") {
    const url = String(form.get("jwks_uri") ?? "").trim();
    if (!/^https:\/\//.test(url)) {
      return refused("jwks_uri", "Enter the https URL where it publishes its keys.");
    }
    changes = { jwks_uri: url };
    saved = "Its keys are read from that URL now.";
  } else {
    const pasted = readPastedKeys(String(form.get("jwks") ?? ""));
    if (!pasted.ok) {
      return refused("jwks", pasted.message);
    }
    changes = { jwks: pasted.jwks };
    saved = pasted.jwks.keys.length === 1 ? "Key saved." : `${pasted.jwks.keys.length} keys saved.`;
  }

  return perform(
    async ({ api }) => {
      await api.clients.update(clientId, changes);
      refresh();

      return saved;
    },
    { changed: changedMeanwhile("application") },
  );
}

const requestsSchema = z
  .strictObject({
    require_signed_request_object: z.boolean(),
    request_object_signing_alg: z.enum(REQUEST_OBJECT_ALGORITHMS, "Choose an algorithm.").nullable(),
    request_object_encryption_alg: z.enum(REQUEST_OBJECT_ENCRYPTION_ALGORITHMS, "Choose an algorithm.").nullable(),
    request_object_encryption_enc: z
      .enum(REQUEST_OBJECT_CONTENT_ENCRYPTIONS, "Choose a content encryption.")
      .nullable(),
  })
  .partial()
  // OpenID Connect Dynamic Client Registration §2: a content encryption goes with an algorithm. Clavia refuses it too,
  // and decides when the algorithm is not part of the change.
  .refine(
    (value) =>
      value.request_object_encryption_enc === undefined ||
      value.request_object_encryption_enc === null ||
      value.request_object_encryption_alg !== null,
    {
      path: ["request_object_encryption_enc"],
      message: "Choose an algorithm first: a content encryption goes with one.",
    },
  );

/**
 * What Clavia requires of the application's request objects and accepts: whether it must sign every authorization
 * request, the one algorithm it signs with, and how it encrypts them, when it declared that. Clavia then refuses an
 * unsigned request, one signed another way, and one encrypted another way. The card sends only what changed (a
 * PATCH), so Clavia keeps the rest as it is.
 */
export async function saveRequests(clientId: string, _: ActionState, changes: unknown): Promise<ActionState> {
  const parsed = parse(requestsSchema, changes);
  if (!parsed.ok) {
    return parsed.state;
  }
  // The dashboard's own sign-in does not sign its requests: requiring it would lock every operator out.
  if (clientId === (await site()).clientId && parsed.data.require_signed_request_object === true) {
    return refused(
      "require_signed_request_object",
      "This is the dashboard's own application. It does not sign its requests, so requiring it would lock every operator out.",
    );
  }

  return perform(
    async ({ api }) => {
      await api.clients.update(clientId, parsed.data);
      refresh();

      return parsed.data.require_signed_request_object === true
        ? "Saved. It must sign every authorization request now."
        : "Requests saved.";
    },
    { changed: changedMeanwhile("application") },
  );
}

function refused(field: string, message: string): ActionState {
  return { status: "error", message, fields: { [field]: message }, at: Date.now() };
}
