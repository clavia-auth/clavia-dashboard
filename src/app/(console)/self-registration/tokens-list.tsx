import type { Route } from "next";

import { Button, EmptyState, Identifier, Pager, StatusChip } from "@/components/clavia";
import type { InitialAccessToken, InitialAccessTokenState, Page } from "@/core/management/schemas";

import { RevokeTokenButton } from "./revoke-token-button";
import { registrationsUsed, TOKEN_STATES, tokenExpiry } from "./words";

/**
 * One page of initial access tokens as the card shows it: the table and its pager, or why there is nothing to show
 * (none issued, as an operator who can issue one or one who cannot; none in the state chosen; or no match for the
 * search, with the way back). Clavia searches the description and filters by state. Issuing one is the page head's
 * button alone: the empty list says what to do, and never offers it a second time.
 */
export function TokensList({
  tokens,
  search,
  state,
  canIssue,
  canRevoke,
}: {
  tokens: Page<InitialAccessToken>;
  search: string | undefined;
  state: InitialAccessTokenState | undefined;
  canIssue: boolean;
  canRevoke: boolean;
}) {
  if (tokens.total === 0) {
    if (search !== undefined) {
      return (
        <EmptyState title="No match" action={<Button href={listHref(undefined, state)}>Clear the search</Button>}>
          No token&apos;s description contains “{search}”.
        </EmptyState>
      );
    }
    if (state !== undefined) {
      return (
        <EmptyState title="None in that state" action={<Button href="/self-registration">Show any state</Button>}>
          No access token is {TOKEN_STATES[state].label.toLowerCase()}.
        </EmptyState>
      );
    }

    return canIssue ? (
      <EmptyState title="No access token issued">
        Issue the first to let a partner&apos;s software register itself, as many times as you allow.
      </EmptyState>
    ) : (
      <EmptyState title="No access token issued">
        Tokens appear here once an administrator issues them. Your roles do not grant{" "}
        <code className="cl-word">create:initial_access_tokens</code>, so you can&apos;t issue one here.
      </EmptyState>
    );
  }

  return (
    <>
      <div className="cl-table-wrap">
        <table className="cl-table cl-tokens-table">
          <caption className="cl-sr-only">Initial access tokens, newest first</caption>
          <thead>
            <tr>
              <th scope="col">Description</th>
              <th scope="col">Token ID</th>
              <th scope="col">State</th>
              <th scope="col" className="cl-num">
                Registered
              </th>
              <th scope="col">Expires</th>
              <th scope="col">
                <span className="cl-sr-only">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {tokens.items.map((token) => {
              const state = TOKEN_STATES[token.state];
              const expiry = tokenExpiry(token);

              return (
                <tr key={token.id}>
                  <td className="cl-strong">{token.description}</td>
                  <td>
                    <Identifier
                      value={token.id}
                      shown={`${token.id.slice(0, 8)}…`}
                      name={`the ID of ${token.description}`}
                    />
                  </td>
                  <td>
                    <StatusChip state={state.state}>{state.label}</StatusChip>
                  </td>
                  <td className="cl-num cl-nowrap">{registrationsUsed(token)}</td>
                  <td className="cl-nowrap">
                    {expiry ?? (
                      <>
                        <span aria-hidden="true">—</span>
                        <span className="cl-sr-only">No longer matters</span>
                      </>
                    )}
                  </td>
                  <td className="cl-row-actions">
                    {canRevoke ? (
                      <RevokeTokenButton
                        tokenId={token.id}
                        description={token.description}
                        uses={token.uses}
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
      <Pager
        path="/self-registration"
        query={{ q: search, state }}
        page={tokens.page}
        perPage={tokens.per_page}
        total={tokens.total}
      />
    </>
  );
}

/** The list with this search and state, the page left out. */
function listHref(search: string | undefined, state: InitialAccessTokenState | undefined): Route {
  const query = new URLSearchParams();
  if (search !== undefined) query.set("q", search);
  if (state !== undefined) query.set("state", state);
  const qs = query.toString();

  return (qs === "" ? "/self-registration" : `/self-registration?${qs}`) as Route;
}
