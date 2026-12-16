"use client";

import { Identifier, Notice, SecretOnceDialog } from "@/components/clavia";

import type { CreatedTenantSecret } from "./actions";

/**
 * A new tenant's bootstrap client, its secret shown once: with it, the tenant's own token endpoint gives a token for the
 * tenant's own Management API, where it is administered. Then how the administrator's invitation went, if one was
 * asked for: a mail that failed leaves the tenant made, and the tenant's own Management API sends it again.
 */
export function TenantSecretDialog({ created, onDone }: { created: CreatedTenantSecret | null; onDone: () => void }) {
  return (
    <SecretOnceDialog
      open={created !== null}
      title={`${created?.name ?? "Tenant"} created`}
      intro="Its bootstrap client holds every permission of the tenant's Management API. Ask the tenant's token endpoint for a token with the client credentials grant, its audience the Management API below."
      facts={
        created !== null ? (
          <>
            <InvitationNotice created={created} />
            <dl className="cl-facts">
              <dt>Issuer</dt>
              <dd>
                <Identifier value={created.issuer} name="the issuer" />
              </dd>
              <dt>Token endpoint</dt>
              <dd>
                <Identifier value={created.tokenEndpoint} name="the token endpoint" />
              </dd>
              <dt>Audience</dt>
              <dd>
                <Identifier value={created.audience} name="the audience" />
              </dd>
              <dt>Client ID</dt>
              <dd>
                <Identifier value={created.clientId} name="the client ID" />
              </dd>
            </dl>
          </>
        ) : null
      }
      secretTitle="Copy the client secret now"
      secret={created?.secret ?? ""}
      onDone={onDone}
    >
      Clavia keeps only its hash and never shows it again. If it is lost, the tenant&apos;s administrator makes another
      client in the tenant.
    </SecretOnceDialog>
  );
}

function InvitationNotice({ created }: { created: CreatedTenantSecret }) {
  if (created.administrator === null || created.invitation === null) {
    return null;
  }
  if (created.invitation === "failed") {
    return (
      <Notice tone="attention" title="The invitation could not be sent">
        {`${created.administrator} has an account in the tenant, but the mail failed. Send it again through the tenant's own Management API (a password link for that account).`}
      </Notice>
    );
  }

  return (
    <Notice tone="ok" title="Invitation sent">
      {`${created.administrator} was mailed an invitation to choose a password and administer the tenant.`}
    </Notice>
  );
}
