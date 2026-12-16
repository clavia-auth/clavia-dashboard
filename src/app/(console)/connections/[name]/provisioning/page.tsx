import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { RelativeTime } from "@/components/app/relative-time";
import { Badge, Card, EmptyState, Identifier, Notice, StatusChip, type State } from "@/components/clavia";
import {
  expiringToken,
  formatDate,
  inDays,
  isEnterprise,
  isProvisionable,
  scimBaseUrl,
  TOKEN_STATE_LABELS,
  type TokenState,
  tokenState,
} from "@/core/connections";
import type { ProvisioningToken } from "@/core/management/schemas";
import { load } from "@/server/load";
import { signedIn } from "@/server/operator";

import { connectionByName, renderedAt } from "../data";
import { IssueTokenDialog } from "./issue-token-dialog";
import { RevokeTokenButton } from "./revoke-token-button";
import { site } from "@/server/site";

export const metadata: Metadata = { title: "Provisioning" };

const TOKEN_CHIPS: Readonly<Record<TokenState, State>> = {
  active: "in-place",
  "expires-soon": "attention",
  expired: "recommended",
  revoked: "recommended",
};

/**
 * How a directory (Entra ID, Okta) provisions this sign-in method's accounts through SCIM: where it sends its
 * requests, the tokens it holds, and a warning when an active one is about to run out. Whether sign-in then needs a
 * provisioned account is in the Settings tab.
 */
export default async function ProvisioningPage({ params }: { params: Promise<{ name: string }> }) {
  const { operator, api } = await signedIn();
  const { name } = await params;
  const connection = await connectionByName(name);
  if (!isProvisionable(connection.strategy)) {
    notFound();
  }
  const enterprise = isEnterprise(connection.strategy);
  const canIssue = operator.can("create:provisioning_tokens");
  const tokens = operator.can("read:provisioning_tokens")
    ? await load(api.provisioningTokens.list({ connection: connection.name, perPage: 100 }))
    : null;
  const expiring = tokens !== null ? expiringToken(tokens.items, renderedAt()) : null;

  return (
    <>
      {expiring !== null ? (
        <Notice
          tone="attention"
          title={`The token “${expiring.token.description}” expires ${inDays(expiring.days)}`}
          action={
            canIssue ? (
              <IssueTokenDialog connection={connection.name} enterprise={enterprise} label="Issue a new token…" />
            ) : undefined
          }
        >
          On {formatDate(expiring.token.expires_at)} its directory can no longer create, change or deactivate people
          here. Issue a new token, paste it into the directory, then revoke this one.
        </Notice>
      ) : null}
      <Card
        title="Directory provisioning"
        description="A directory such as Entra ID or Okta creates, changes and removes this sign-in method's people through SCIM 2.0, with a token you issue here."
        actions={
          canIssue && tokens !== null ? (
            <IssueTokenDialog connection={connection.name} enterprise={enterprise} />
          ) : undefined
        }
      >
        <dl className="cl-facts">
          <dt>SCIM base URL</dt>
          <dd>
            <Identifier value={scimBaseUrl((await site()).managementApi)} />
          </dd>
        </dl>
      </Card>
      {tokens === null ? (
        <Notice title="Tokens not shown">
          Your roles do not grant <code className="cl-word">read:provisioning_tokens</code>, which listing the tokens
          needs.
        </Notice>
      ) : (
        <Card title="Tokens" flush>
          {tokens.items.length === 0 ? (
            <EmptyState title="No token issued">
              {canIssue
                ? "Issue one, and give it with the base URL to the directory."
                : "Your roles do not grant create:provisioning_tokens, which issuing one needs."}
            </EmptyState>
          ) : (
            <TokensTable
              tokens={tokens.items}
              enterprise={enterprise}
              canRevoke={operator.can("delete:provisioning_tokens")}
            />
          )}
        </Card>
      )}
    </>
  );
}

function TokensTable({
  tokens,
  enterprise,
  canRevoke,
}: {
  tokens: readonly ProvisioningToken[];
  enterprise: boolean;
  canRevoke: boolean;
}) {
  return (
    <div className="cl-table-wrap">
      <table className="cl-table">
        <caption className="cl-sr-only">Provisioning tokens, newest first</caption>
        <thead>
          <tr>
            <th scope="col">Description</th>
            <th scope="col">State</th>
            <th scope="col">Options</th>
            <th scope="col">Expires</th>
            <th scope="col">Issued</th>
            <th scope="col">
              <span className="cl-sr-only">Actions</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {tokens.map((token) => {
            const state = tokenState(token);

            return (
              <tr key={token.id}>
                <td>{token.description}</td>
                <td>
                  <StatusChip state={TOKEN_CHIPS[state]}>{TOKEN_STATE_LABELS[state]}</StatusChip>
                </td>
                <td>
                  <span className="cl-badges">
                    {enterprise ? <Badge mono>{token.subject_attribute}</Badge> : null}
                    {token.addresses_trusted ? <Badge>Addresses trusted</Badge> : null}
                    {token.delete_deactivates ? <Badge>Delete deactivates</Badge> : null}
                    {!enterprise && !token.addresses_trusted && !token.delete_deactivates ? (
                      <>
                        <span aria-hidden="true">—</span>
                        <span className="cl-sr-only">None</span>
                      </>
                    ) : null}
                  </span>
                </td>
                <td className="cl-nowrap">
                  {token.state === "revoked" ? (
                    <>
                      <span aria-hidden="true">—</span>
                      <span className="cl-sr-only">Revoked</span>
                    </>
                  ) : (
                    <RelativeTime value={token.expires_at} />
                  )}
                </td>
                <td className="cl-nowrap">
                  <RelativeTime value={token.created_at} />
                </td>
                <td>
                  {canRevoke ? (
                    <RevokeTokenButton
                      tokenId={token.id}
                      description={token.description}
                      active={token.state === "active"}
                    />
                  ) : null}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
