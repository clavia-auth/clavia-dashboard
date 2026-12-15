import { describe, expect, it } from "vitest";

import {
  keptRequests,
  type RequestsDraft,
  requestsDraftOf,
  requestsPatchOf,
} from "@/app/(console)/applications/[clientId]/signed-requests/requests";

import { client } from "../support/clients";

const copy = requestsDraftOf(
  client({
    require_signed_request_object: false,
    request_object_signing_alg: "ES256",
    request_object_encryption_alg: "RSA-OAEP-256",
    request_object_encryption_enc: "A256GCM",
  }),
);
const edit = (changes: Partial<RequestsDraft>): RequestsDraft => ({ ...copy, ...changes });

describe("what the Requests card sends", () => {
  it("is nothing for the application as Clavia keeps it", () => {
    expect(requestsPatchOf(copy, copy)).toEqual({});
  });

  it("is only what changed, any and the default sent as null", () => {
    expect(
      requestsPatchOf(copy, edit({ request_object_signing_alg: "any", require_signed_request_object: true })),
    ).toEqual({
      require_signed_request_object: true,
      request_object_signing_alg: null,
    });
    expect(requestsPatchOf(copy, edit({ request_object_encryption_enc: "default" }))).toEqual({
      request_object_encryption_enc: null,
    });
  });

  it("drops the content encryption with the algorithm: the select is then disabled, and Clavia refuses one alone", () => {
    expect(requestsPatchOf(copy, edit({ request_object_encryption_alg: "any" }))).toEqual({
      request_object_encryption_alg: null,
      request_object_encryption_enc: null,
    });
  });
});

describe("the card over a newer copy, after a save refused because the application changed meanwhile", () => {
  it("keeps what the operator changed, shows the rest as it is now, and sends only the operator's change again", () => {
    const theirs = { ...copy, require_signed_request_object: true };
    const kept = keptRequests(copy, edit({ request_object_signing_alg: "Ed25519" }), theirs);

    expect(kept).toEqual({ ...theirs, request_object_signing_alg: "Ed25519" });
    expect(requestsPatchOf(theirs, kept)).toEqual({ request_object_signing_alg: "Ed25519" });
  });
});
