import type { Metadata } from "next";

import { config } from "@/server/config";
import { signedIn } from "@/server/operator";

import { applicationById } from "../data";
import { KeysCard } from "./keys-card";
import { RequestsCard } from "./requests-card";

export const metadata: Metadata = { title: "Signed requests" };

/**
 * The application's signed authorization requests (RFC 9101, Clavia's `docs/design/signed-authorization-requests.md`
 * and `encrypted-request-objects.md`): the application signs its request objects, and may encrypt them to Clavia's
 * encryption key; Clavia verifies them with the public keys registered here, decrypts them with its own key, and
 * requires and accepts what the second card says. Not the server's own signing keys, which are under Keys.
 */
export default async function ApplicationSignedRequestsPage({ params }: { params: Promise<{ clientId: string }> }) {
  const { operator } = await signedIn();
  const { clientId } = await params;
  const client = await applicationById(clientId);
  const editable = operator.can("update:clients");

  return (
    <>
      <KeysCard
        key={`${JSON.stringify(client.jwks)}:${client.jwks_uri ?? ""}`}
        clientId={client.client_id}
        name={client.name}
        jwks={client.jwks}
        jwksUri={client.jwks_uri}
        requireSigned={client.require_signed_request_object}
        editable={editable}
      />
      <RequestsCard
        key={[
          client.require_signed_request_object,
          client.request_object_signing_alg,
          client.request_object_encryption_alg,
          client.request_object_encryption_enc,
        ].join(":")}
        clientId={client.client_id}
        name={client.name}
        algorithm={client.request_object_signing_alg}
        requireSigned={client.require_signed_request_object}
        encryptionAlgorithm={client.request_object_encryption_alg}
        contentEncryption={client.request_object_encryption_enc}
        requirePushed={client.require_pushed_authorization_requests}
        hasKeys={client.jwks !== null || client.jwks_uri !== null}
        editable={editable}
        dashboard={client.client_id === config().clientId}
      />
    </>
  );
}
