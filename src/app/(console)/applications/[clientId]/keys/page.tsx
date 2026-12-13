import type { Metadata } from "next";

import { config } from "@/server/config";
import { signedIn } from "@/server/operator";

import { applicationById } from "../data";
import { KeysForm } from "./keys-form";

export const metadata: Metadata = { title: "Keys" };

/**
 * The public keys the application signs its authorization requests with, and whether it must sign them (Clavia's
 * signed authorization requests, RFC 9101).
 */
export default async function ApplicationKeysPage({ params }: { params: Promise<{ clientId: string }> }) {
  const { operator } = await signedIn();
  const { clientId } = await params;
  const client = await applicationById(clientId);

  return (
    <KeysForm
      clientId={client.client_id}
      jwks={client.jwks}
      jwksUri={client.jwks_uri}
      algorithm={client.request_object_signing_alg}
      requireSigned={client.require_signed_request_object}
      encryptionAlgorithm={client.request_object_encryption_alg}
      contentEncryption={client.request_object_encryption_enc}
      requirePushed={client.require_pushed_authorization_requests}
      editable={operator.can("update:clients")}
      dashboard={client.client_id === config().clientId}
    />
  );
}
