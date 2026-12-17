import type { Metadata, Route } from "next";
import Link from "next/link";

import { RelativeTime } from "@/components/app/relative-time";
import { Restricted } from "@/components/app/restricted";
import { Button, Card, Identifier, Notice, StatusChip } from "@/components/clavia";
import { formatDate } from "@/core/connections";
import { customDomainNotice, customDomainState, recordsToPublish } from "@/core/custom-domains";
import { signedIn } from "@/server/operator";

import { customDomainById, renderedAt } from "../data";
import { CustomDomainActions } from "./custom-domain-actions";
import { VerifyButton } from "./verify-button";

type Props = { params: Promise<{ customDomainId: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { customDomainId } = await params;
  const { domain } = await customDomainById(customDomainId);

  return { title: domain };
}

/**
 * A custom domain's page: its state; while there is something to do, a notice saying what; the records its zone needs,
 * each copyable, and Verify; where it stands (its issuer, when it was added, verified, last missing, lapsed); deleting
 * it in the More menu.
 */
export default async function CustomDomainPage({ params }: Props) {
  const { operator } = await signedIn();
  if (!operator.can("read:custom_domains")) {
    return <Restricted scope="read:custom_domains" what="custom domains" />;
  }
  const { customDomainId } = await params;
  const domain = await customDomainById(customDomainId);
  const now = renderedAt();
  const state = customDomainState(domain, now);
  const notice = customDomainNotice(domain, now, (at) => formatDate(at.toISOString()));
  const canVerify = operator.can("create:custom_domains");
  // Verified and found, there is nothing to look for: Verify is offered while there is.
  const toVerify = domain.status !== "verified" || domain.failing_since !== null;

  return (
    <>
      <nav className="cl-crumbs" aria-label="Breadcrumb">
        <Link href="/custom-domains">Custom domains</Link>
        <span aria-hidden="true">/</span>
        <span aria-current="page">{domain.domain}</span>
      </nav>
      <div className="cl-head">
        <div className="cl-head-text">
          <span className="cl-head-kind">Custom domain</span>
          <h1 className="cl-head-title cl-break">{domain.domain}</h1>
          <div className="cl-head-meta">
            <Identifier value={domain.id} label="ID" />
            <StatusChip state={state.state}>{state.label}</StatusChip>
          </div>
        </div>
        <div className="cl-head-actions">
          {canVerify && toVerify ? <VerifyButton customDomainId={domain.id} /> : null}
          {operator.can("delete:custom_domains") ? (
            <CustomDomainActions
              customDomainId={domain.id}
              domain={domain.domain}
              serving={domain.status === "verified"}
            />
          ) : null}
        </div>
      </div>
      {notice !== null ? (
        <Notice tone={notice.tone} title={notice.title}>
          {notice.body}
        </Notice>
      ) : null}
      <div className="cl-flow">
        <Card
          title="DNS records"
          description="Publish these in the domain's zone, at its DNS provider. Keep the TXT record: Clavia looks for it every day."
        >
          <div className="cl-table-wrap">
            <table className="cl-table">
              <caption className="cl-sr-only">The records the domain&apos;s zone needs</caption>
              <thead>
                <tr>
                  <th scope="col">Type</th>
                  <th scope="col">Name</th>
                  <th scope="col">Value</th>
                </tr>
              </thead>
              <tbody>
                {recordsToPublish(domain).map((record) => (
                  <tr key={record.type}>
                    <td>
                      {record.type}
                      <span className="cl-sub">{record.why}</span>
                    </td>
                    <td>
                      <Identifier value={record.name} name={`the ${record.type} record's name`} />
                    </td>
                    <td>
                      <Identifier value={record.value} name={`the ${record.type} record's value`} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {domain.cname_target === null ? (
            <Notice tone="attention" title="Custom domains are off on this server">
              Clavia names no host for the domain&apos;s CNAME, and refuses to verify it, until its operators turn
              custom domains on.
            </Notice>
          ) : null}
        </Card>
        <Card
          title="Where it stands"
          actions={
            operator.can("read:audit_events") ? (
              <Button
                variant="quiet"
                size="sm"
                href={`/audit?target_type=custom_domain&target_id=${encodeURIComponent(domain.id)}` as Route}
              >
                Open in the audit log
              </Button>
            ) : undefined
          }
        >
          <dl className="cl-facts">
            <dt>Issuer</dt>
            <dd>
              <Identifier value={domain.issuer} name="the issuer" />
            </dd>
            <dt>Added</dt>
            <dd>
              <RelativeTime value={domain.created_at} />
            </dd>
            <dt>Verified</dt>
            <dd>{domain.verified_at === null ? "Never" : <RelativeTime value={domain.verified_at} />}</dd>
            {domain.failing_since !== null ? (
              <>
                <dt>Record missing since</dt>
                <dd>
                  <RelativeTime value={domain.failing_since} />
                </dd>
              </>
            ) : null}
            {domain.lapsed_at !== null ? (
              <>
                <dt>Lapsed</dt>
                <dd>
                  <RelativeTime value={domain.lapsed_at} />
                </dd>
              </>
            ) : null}
          </dl>
        </Card>
      </div>
    </>
  );
}
