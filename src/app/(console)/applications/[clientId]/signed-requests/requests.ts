import { keepEdits } from "@/core/drafts";
import type {
  Client,
  RequestObjectEncryptionAlg,
  RequestObjectEncryptionEnc,
  RequestObjectSigningAlg,
} from "@/core/management/schemas";

/**
 * The rules of the Requests card, apart from React so they are tested on their own: what the card holds, and what
 * saving it sends, which is only what changed (a PATCH), so a save never restates a setting someone else changed.
 */

/** The card as the operator edits it: `any` and `default` are the selects' words for none declared. */
export type RequestsDraft = {
  require_signed_request_object: boolean;
  request_object_signing_alg: RequestObjectSigningAlg | "any";
  request_object_encryption_alg: RequestObjectEncryptionAlg | "any";
  request_object_encryption_enc: RequestObjectEncryptionEnc | "default";
};

/** What the Management API takes for each of them. */
export type RequestsPatch = Partial<{
  require_signed_request_object: boolean;
  request_object_signing_alg: RequestObjectSigningAlg | null;
  request_object_encryption_alg: RequestObjectEncryptionAlg | null;
  request_object_encryption_enc: RequestObjectEncryptionEnc | null;
}>;

type RequestsSettings = Pick<
  Client,
  | "require_signed_request_object"
  | "request_object_signing_alg"
  | "request_object_encryption_alg"
  | "request_object_encryption_enc"
>;

/** The card as it starts: the application as Clavia keeps it. */
export function requestsDraftOf(client: RequestsSettings): RequestsDraft {
  return {
    require_signed_request_object: client.require_signed_request_object,
    request_object_signing_alg: client.request_object_signing_alg ?? "any",
    request_object_encryption_alg: client.request_object_encryption_alg ?? "any",
    request_object_encryption_enc: client.request_object_encryption_enc ?? "default",
  };
}

/** The draft as Clavia reads it: no content encryption without an algorithm (the select is then disabled). */
function valuesOf(draft: RequestsDraft): Required<RequestsPatch> {
  const declared = draft.request_object_encryption_alg === "any" ? null : draft.request_object_encryption_alg;

  return {
    require_signed_request_object: draft.require_signed_request_object,
    request_object_signing_alg: draft.request_object_signing_alg === "any" ? null : draft.request_object_signing_alg,
    request_object_encryption_alg: declared,
    request_object_encryption_enc:
      declared === null || draft.request_object_encryption_enc === "default"
        ? null
        : draft.request_object_encryption_enc,
  };
}

/** What saving sends: only the settings that differ from Clavia's copy, as the Management API takes them. */
export function requestsPatchOf(copy: RequestsDraft, draft: RequestsDraft): RequestsPatch {
  const before = valuesOf(copy);
  const after = valuesOf(draft);

  return Object.fromEntries(
    (Object.keys(after) as (keyof RequestsPatch)[])
      .filter((setting) => before[setting] !== after[setting])
      .map((setting) => [setting, after[setting]]),
  ) as RequestsPatch;
}

/** The draft over a newer copy, after a save refused because the application changed meanwhile (issue 256). */
export function keptRequests(base: RequestsDraft, mine: RequestsDraft, theirs: RequestsDraft): RequestsDraft {
  return keepEdits(base, mine, theirs, valuesOf);
}
