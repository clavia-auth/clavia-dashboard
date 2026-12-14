import type { Metadata, Route } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { pageFrom } from "@/components/app/pager";
import { Restricted } from "@/components/app/restricted";
import { TableSkeleton } from "@/components/app/table-skeleton";
import { Card, Identifier, Notice, SearchField } from "@/components/clavia";
import { publishedUrl } from "@/core/endpoints";
import { discovery } from "@/server/discovery";
import { load } from "@/server/load";
import { signedIn } from "@/server/operator";

import { IssueTokenDialog } from "./issue-token-dialog";
import { TokensList } from "./tokens-list";
import { openness, whoMayRegister } from "./words";

export const metadata: Metadata = { title: "Self-registration" };

const PER_PAGE = 25;

/**
 * Software registering itself as an application (RFC 7591): how registration is open, as far as Clavia says, and the
 * initial access tokens that let a partner's software in, a page at a time.
 */
export default async function SelfRegistrationPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; page?: string }>;
}) {
  const { operator, api } = await signedIn();
  if (!operator.can("read:initial_access_tokens")) {
    return <Restricted scope="read:initial_access_tokens" what="self-registration" />;
  }
  const { q, page } = await searchParams;
  const search = q?.trim() || undefined;
  // How many applications registered with no token: the Management API's only sign of `open` registration, past or
  // present, since it does not say how the server is set. The total of a one-row page.
  const [metadata, unvetted] = await Promise.all([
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
            {endpoint !== null ? (
              <Identifier value={endpoint} name="the registration endpoint" />
            ) : metadata === null ? (
              "Unknown: Clavia's discovery document could not be read."
            ) : (
              "None: Clavia publishes none while registration is off."
            )}
          </dd>
          <dt>Who may register</dt>
          <dd>{whoMayRegister(openness(metadata !== null, endpoint))}</dd>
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
            Deleted when never used: after 30 days, or a day if unvetted, unless the server says otherwise. The
            server&apos;s daily <code className="cl-word">bin/clavia clients:purge-unused</code> does it.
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
        </div>
        <Suspense key={`${search ?? ""}:${page ?? ""}`} fallback={<TableSkeleton columns={5} rows={5} />}>
          <TokensTable search={search} page={pageFrom(page)} canIssue={canIssue} endpoint={endpoint} />
        </Suspense>
      </Card>
    </>
  );
}

async function TokensTable({
  search,
  page,
  canIssue,
  endpoint,
}: {
  search: string | undefined;
  page: number;
  canIssue: boolean;
  endpoint: string | null;
}) {
  const { operator, api } = await signedIn();
  const tokens = await load(api.initialAccessTokens.list({ search, page, perPage: PER_PAGE }));

  return (
    <TokensList
      tokens={tokens}
      search={search}
      canIssue={canIssue}
      canRevoke={operator.can("delete:initial_access_tokens")}
      endpoint={endpoint}
    />
  );
}
