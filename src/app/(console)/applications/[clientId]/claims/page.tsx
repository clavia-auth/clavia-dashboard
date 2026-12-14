import type { Metadata } from "next";

import { ClaimsTable } from "@/components/app/claims-table";
import { Card, Notice } from "@/components/clavia";
import { previewClaims } from "@/server/claims-preview";
import { signedIn } from "@/server/operator";

import { applicationById } from "../data";
import { saveApplicationClaims } from "./actions";

export const metadata: Metadata = { title: "Claims" };

/**
 * The application's custom claims (Clavia's `docs/design/custom-claims.md`): what its ID tokens and userinfo answers
 * carry about the person beyond the standard claims, with a preview from a real person's account. A first-party
 * application's only: Clavia refuses them for a third-party one.
 */
export default async function ApplicationClaimsPage({ params }: { params: Promise<{ clientId: string }> }) {
  const { operator } = await signedIn();
  const { clientId } = await params;
  const client = await applicationById(clientId);

  if (!client.is_first_party) {
    return (
      <Card title="Custom claims">
        <Notice title="A third-party application takes no custom claims">
          Clavia refuses them: it is shown only what the person allows, and no consent screen could name these claims to
          them. Its tokens carry the standard claims the scopes release.
        </Notice>
      </Card>
    );
  }

  return (
    <ClaimsTable
      key={JSON.stringify(client.claims)}
      application
      name={client.name}
      mappings={client.claims}
      editable={operator.can("update:clients")}
      description="What its ID tokens and userinfo answers carry about the person, after the standard claims and what the scopes release. Each claim says where it goes; roles is not a name it may use."
      save={saveApplicationClaims.bind(null, client.client_id)}
      preview={operator.can("read:users") ? previewClaims.bind(null, { kind: "application" }) : null}
      previewUnavailable={
        <>
          Your roles do not grant <code className="cl-word">read:users</code>, which looking a person up needs.
        </>
      }
    />
  );
}
