import type { Metadata, Route } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { Restricted } from "@/components/app/restricted";
import { Card, Identifier, Notice, pageFrom, SearchField, TableSkeleton } from "@/components/clavia";
import { publishedUrl } from "@/core/endpoints";
import type { InitialAccessTokenState } from "@/core/management/schemas";
import { discovery } from "@/server/discovery";
import { load } from "@/server/load";
import { signedIn } from "@/server/operator";

import { IssueTokenDialog } from "./issue-token-dialog";
import { StateFilter } from "./state-filter";
import { TokensList } from "./tokens-list";
import { stateFrom, unusedRegistrations, whoMayRegister } from "./words";

export const metadata: Metadata = { title: "Self-registration" };

const PER_PAGE = 25;

/**
 * Software registering itself as an application (RFC 7591): how registration is open on the server and how long unused
 * registrations are kept (`GET /client-registration`), the address discovery publishes, and the initial access tokens
 * that let a partner's software in, a page at a time, by state.
 */
export default async function SelfRegistrationPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; page?: string; state?: string }>;
}) {
  const { operator, api } = await signedIn();
  if (!operator.can("read:initial_access_tokens")) {
    return <Restricted scope="read:initial_access_tokens" what="self-registration" />;
  }
  const { q, page, state: asked } = await searchParams;
  const search = q?.trim() || undefined;
  const state = stateFrom(asked);
  // How many applications registered with no token, whether registration is open now or was: the total of a one-row
  // page.
  const [policy, metadata, unvetted] = await Promise.all([
    load(api.initialAccessTokens.policy()),
    discovery(),
    operator.can("read:clients")
      ? load(api.clients.list({ registration: "open", perPage: 1 })).then((page) => page.total)
      : null,
  ]);
  const endpoint = publishedUrl(metadata, "registration_endpoint");
  const canIssue = operator.can("create:initial_access_tokens");

  return (
    <>
      <div className="cl-head">
        <div className="cl-head-text">
          <h1 className="cl-head-title">Self-registration</h1>
          <p className="cl-head-desc">
            Software that registers itself as an application (RFC 7591), such as a partner&apos;s tool. What it
            registers is always third-party and never reaches a system API.
          </p>
        </div>
        {canIssue ? (
          <div className="cl-head-actions">
            <IssueTokenDialog endpoint={endpoint} />
          </div>
        ) : null}
      </div>
      <Card title="How registration is open">
        <dl className="cl-facts">
          <dt>Registration endpoint</dt>
          <dd>
            {policy.mode === "off" ? (
              "None: Clavia publishes none while registration is off."
            ) : endpoint !== null ? (
              <Identifier value={endpoint} name="the registration endpoint" />
            ) : (
              "Unknown: Clavia's discovery document could not be read."
            )}
          </dd>
          <dt>Who may register</dt>
          <dd>{whoMayRegister(policy.mode)}</dd>
          {unvetted !== null ? (
            <>
              <dt>Unvetted applications</dt>
              <dd>
                {unvetted === 0 ? (
                  "None registered."
                ) : (
                  <Link href={"/applications?registration=open" as Route}>
                    {unvetted === 1
                      ? "1 registered with no token"
                      : `${unvetted.toLocaleString("en")} registered with no token`}
                  </Link>
                )}
              </dd>
            </>
          ) : null}
          <dt>Unused registrations</dt>
          <dd>
            {unusedRegistrations(policy)} The server&apos;s daily{" "}
            <code className="cl-word">bin/clavia clients:purge-unused</code> does it.
          </dd>
        </dl>
        <Notice title="Set on the server">
          Change who may register with <code className="cl-word">CLAVIA_CLIENT_REGISTRATION</code>:{" "}
          <code className="cl-word">off</code>, <code className="cl-word">token</code> or{" "}
          <code className="cl-word">open</code>. With <code className="cl-word">open</code>, anyone may register without
          a token, and what they register is unvetted: nobody has checked it, it reaches only the APIs that accept
          unvetted applications, and its consent screen warns people.
        </Notice>
      </Card>
      <Card
        title="Access tokens"
        description="Each lets a partner register a number of applications before it expires. Revoking one stops new registrations; what it registered keeps working."
        flush
      >
        <div className="cl-toolbar">
          <SearchField label="Search by description" />
          <StateFilter />
        </div>
        <Suspense
          key={`${search ?? ""}:${page ?? ""}:${state ?? ""}`}
          fallback={<TableSkeleton columns={5} rows={5} />}
        >
          <TokensTable search={search} state={state} page={pageFrom(page)} canIssue={canIssue} />
        </Suspense>
      </Card>
    </>
  );
}

async function TokensTable({
  search,
  state,
  page,
  canIssue,
}: {
  search: string | undefined;
  state: InitialAccessTokenState | undefined;
  page: number;
  canIssue: boolean;
}) {
  const { operator, api } = await signedIn();
  const tokens = await load(api.initialAccessTokens.list({ search, state, page, perPage: PER_PAGE }));

  return (
    <TokensList
      tokens={tokens}
      search={search}
      state={state}
      canIssue={canIssue}
      canRevoke={operator.can("delete:initial_access_tokens")}
    />
  );
}
