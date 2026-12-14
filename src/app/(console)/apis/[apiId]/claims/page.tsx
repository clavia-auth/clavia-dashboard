import type { Metadata } from "next";

import { ClaimsTable } from "@/components/app/claims-table";
import { Card, EmptyState } from "@/components/clavia";
import { previewClaims } from "@/server/claims-preview";
import { signedIn } from "@/server/operator";

import { apiById } from "../data";
import { saveApiClaims } from "./actions";

export const metadata: Metadata = { title: "Claims" };

/**
 * The API's custom claims (Clavia's `docs/design/custom-claims.md`): what its access tokens, and introspection, carry
 * about the person beside the protocol's claims, with a preview from a real person's account. A system API takes none:
 * its tokens are read by the server alone.
 */
export default async function ApiClaimsPage({ params }: { params: Promise<{ apiId: string }> }) {
  const { operator } = await signedIn();
  const { apiId } = await params;
  const resourceServer = await apiById(apiId);

  if (resourceServer.is_system) {
    return (
      <Card>
        <EmptyState title="The server's own API takes no custom claims">
          Its tokens are read by the server alone, which ignores them.
        </EmptyState>
      </Card>
    );
  }

  return (
    <ClaimsTable
      application={false}
      name={resourceServer.name}
      mappings={resourceServer.claims}
      editable={operator.can("update:resource_servers")}
      description={`What access tokens for ${resourceServer.name} carry about the person, beside the protocol's claims: a value from their account, their application metadata or their roles here, or a fixed one. Third-party applications never receive them.`}
      save={saveApiClaims.bind(null, resourceServer.id)}
      preview={operator.can("read:users") ? previewClaims.bind(null, { kind: "api", apiId: resourceServer.id }) : null}
      previewUnavailable={
        <>
          Your roles do not grant <code className="cl-word">read:users</code>, which looking a person up needs.
        </>
      }
    />
  );
}
