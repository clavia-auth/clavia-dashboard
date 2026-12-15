import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { RelativeTime } from "@/components/app/relative-time";
import { actorName } from "@/components/audit/actor";
import { ActorLabel } from "@/components/audit/actor-label";
import { describeEvent, targetHref } from "@/components/audit/describe";
import { Badge, Button, Card, EmptyState, Notice } from "@/components/clavia";
import type { AuditEvent } from "@/core/management/schemas";
import { postureSummary } from "@/core/posture";
import { auditNames, type AuditNames } from "@/server/audit-names";
import { config } from "@/server/config";
import { load } from "@/server/load";
import { signedIn } from "@/server/operator";

import { figureTotal, joinedThisWeek, posture, refusals, secondFactorShare, signInDays } from "./_overview/data";
import {
  APPLICATIONS,
  type AuditFigure,
  auditFigureHref,
  CHANGE_TYPES,
  joinedCaption,
  type ListFigure,
  overviewGaps,
  PEOPLE,
  REFUSED_SIGN_INS,
  secondFactorCaption,
  SIGN_INS,
} from "./_overview/figures";
import { Greeting } from "./_overview/greeting";
import { PostureBoard } from "./_overview/posture-board";
import { busiestAddress, refusalReasons } from "./_overview/refusals";
import { SignInChart } from "./_overview/sign-in-chart";

export const metadata: Metadata = { title: "Overview" };

/** How many changes "What changed recently" lists. */
const RECENT = 8;

/**
 * The overview: the security posture first, then the period's figures (each a link to the page listing what it
 * counts, with the same filters and period), the week's sign-ins, why sign-ins were refused and what changed recently.
 * Each part needs a scope; an operator without one sees the rest, and a notice names what is missing and the scope
 * that would show it. Every part streams on its own.
 */
export default async function OverviewPage() {
  const { operator } = await signedIn();
  const can = operator.can.bind(operator);
  const canAudit = can("read:audit_events");
  const gaps = overviewGaps(can);
  const lists = [PEOPLE, APPLICATIONS].filter((figure) => can(figure.needs));

  return (
    <>
      <div className="cl-head">
        <div className="cl-head-text">
          <Greeting name={operator.displayName} />
          <p className="cl-head-desc">
            {config().environment}.{" "}
            <Suspense fallback={null}>
              <Summary />
            </Suspense>
          </p>
        </div>
      </div>

      <Suspense fallback={<Pending title="Security posture" />}>
        <Posture />
      </Suspense>

      {canAudit || lists.length > 0 ? (
        <section aria-label="Figures" className="cl-figures">
          {canAudit ? (
            <>
              <AuditTile figure={SIGN_INS} caption={<ShareWithSecondFactor />} />
              <AuditTile figure={REFUSED_SIGN_INS} caption={<BusiestAddress />} />
            </>
          ) : null}
          {lists.map((figure) => (
            <ListTile key={figure.href} figure={figure} caption={figure === PEOPLE ? <JoinedThisWeek /> : undefined} />
          ))}
        </section>
      ) : null}

      {canAudit ? (
        <>
          <div className="cl-columns">
            <Card title="Sign-ins, last 7 days">
              <Suspense fallback={<span className="cl-skeleton cl-skeleton-chart" />}>
                <WeekOfSignIns />
              </Suspense>
            </Card>
            <Suspense fallback={<Pending title="Why sign-ins were refused · 24 h" />}>
              <Reasons />
            </Suspense>
          </div>
          <Card
            title="What changed recently"
            actions={
              <Button variant="quiet" size="sm" href="/audit">
                Open the audit log
              </Button>
            }
            flush
          >
            <Suspense fallback={<span className="cl-skeleton cl-skeleton-rows" />}>
              <RecentChanges />
            </Suspense>
          </Card>
        </>
      ) : null}

      {gaps.length === 0 ? null : (
        <Notice title="Some of the overview is not shown">
          {gaps.map((gap) => (
            <span key={gap.scope} className="cl-gap">
              Your roles do not grant <code className="cl-word">{gap.scope}</code>, which shows {gap.what}.
            </span>
          ))}
        </Notice>
      )}
    </>
  );
}

/** The lede under the greeting: how many things need attention, among the checks the operator's roles allow. */
async function Summary() {
  const { lines } = await posture();
  if (lines.length === 0) return null;
  const summary = postureSummary(lines);

  return lines.some((line) => line.state === "attention") ? (
    <strong className="cl-attention-text">{summary}</strong>
  ) : (
    summary
  );
}

async function Posture() {
  const { lines, missing, failed } = await posture();
  const notes = [
    missing.length === 0
      ? null
      : `Your roles do not grant ${listed(missing)}, so ${missing.length === 1 ? "the check it needs is" : "the checks they need are"} not shown.`,
    failed === 0
      ? null
      : `${failed === 1 ? "One check" : `${failed} checks`} could not be read: Clavia did not answer.`,
  ].filter((note) => note !== null);

  return <PostureBoard lines={lines} footnote={notes.length === 0 ? null : notes.join(" ")} />;
}

function AuditTile({ figure, caption }: { figure: AuditFigure; caption?: React.ReactNode }) {
  return (
    <Link href={auditFigureHref(figure)} className="cl-figure">
      <span className="cl-figure-label">{figure.label}</span>
      <span className="cl-metric">
        <Suspense fallback={<span className="cl-skeleton cl-skeleton-metric" />}>
          <AuditCount figure={figure} />
        </Suspense>
      </span>
      {caption === undefined ? null : <Suspense fallback={null}>{caption}</Suspense>}
    </Link>
  );
}

async function AuditCount({ figure }: { figure: AuditFigure }) {
  return <>{(await figureTotal(figure)).toLocaleString("en")}</>;
}

/** The share of the period's sign-ins completed with a second factor; left out where Clavia cannot count it. */
async function ShareWithSecondFactor() {
  const share = await secondFactorShare();
  if (share === null) return null;

  return (
    <span className="cl-figure-caption cl-muted">{secondFactorCaption(share.withSecondFactor, share.signIns)}</span>
  );
}

/** How many of the people joined this week; left out where Clavia cannot count it. */
async function JoinedThisWeek() {
  const count = await joinedThisWeek();
  if (count === null) return null;

  return <span className="cl-figure-caption cl-muted">{joinedCaption(count)}</span>;
}

/** Where the period's refusals came from, when one address sent more than one of them and every refusal was read. */
async function BusiestAddress() {
  const { events, total } = await refusals();
  const busiest = events.length === total ? busiestAddress(events) : null;
  if (busiest === null) return null;

  return (
    <span className="cl-figure-caption cl-attention-text">
      {busiest.count} came from one address, <span className="cl-mono">{busiest.address}</span>
    </span>
  );
}

function ListTile({ figure, caption }: { figure: ListFigure; caption?: React.ReactNode }) {
  return (
    <Link href={figure.href} className="cl-figure">
      <span className="cl-figure-label">{figure.label}</span>
      <span className="cl-metric">
        <Suspense fallback={<span className="cl-skeleton cl-skeleton-metric" />}>
          <ListCount figure={figure} />
        </Suspense>
      </span>
      {caption === undefined ? null : <Suspense fallback={null}>{caption}</Suspense>}
    </Link>
  );
}

async function ListCount({ figure }: { figure: ListFigure }) {
  const { api } = await signedIn();
  const { total } =
    figure.list === "users" ? await load(api.users.list(figure.query)) : await load(api.clients.list(figure.query));

  return <>{total.toLocaleString("en")}</>;
}

async function WeekOfSignIns() {
  return <SignInChart days={await signInDays()} />;
}

/** The period's refusals by the reason Clavia recorded, and the way to the same events in the audit log. */
async function Reasons() {
  const { events, total } = await refusals();
  const reasons = refusalReasons(events);
  const most = reasons[0]?.count ?? 1;

  return (
    <Card
      title="Why sign-ins were refused · 24 h"
      footer={
        total === 0 ? undefined : (
          <Button variant="quiet" size="sm" href={auditFigureHref(REFUSED_SIGN_INS)}>
            {total === 1
              ? "Open this event in the audit log"
              : `Open these ${total.toLocaleString("en")} events in the audit log`}
          </Button>
        )
      }
    >
      {reasons.length === 0 ? (
        <p className="cl-text cl-muted">No sign-in was refused in the last 24 hours.</p>
      ) : (
        <div className="cl-reasons">
          <ul>
            {reasons.map((reason) => (
              <li key={reason.reason ?? ""}>
                <span className="cl-reason-text">
                  <span>{reason.label}</span>
                  <span className="cl-reason-count">{reason.count.toLocaleString("en")}</span>
                </span>
                <span className="cl-reason-track" aria-hidden="true">
                  <span className="cl-reason-bar" style={{ width: `${Math.round((reason.count / most) * 100)}%` }} />
                </span>
              </li>
            ))}
          </ul>
          {events.length < total ? (
            <p className="cl-text cl-muted">
              {`From the latest ${events.length.toLocaleString("en")} of ${total.toLocaleString("en")}.`}
            </p>
          ) : null}
        </div>
      )}
    </Card>
  );
}

async function RecentChanges() {
  const { api, operator } = await signedIn();
  const page = await load(api.auditEvents.list({ perPage: RECENT, types: CHANGE_TYPES }));
  if (page.items.length === 0) {
    return (
      <EmptyState title="Nothing changed yet">
        Changes to applications, people, roles, APIs, sign-in methods and keys show here.
      </EmptyState>
    );
  }
  const names = await auditNames(page.items, api, operator);

  return (
    <div className="cl-table-wrap">
      <table className="cl-table cl-recent-table">
        <caption className="cl-sr-only">What changed recently, newest first</caption>
        <thead>
          <tr>
            <th scope="col">When</th>
            <th scope="col">Who</th>
            <th scope="col">What happened</th>
            <th scope="col">Kind</th>
          </tr>
        </thead>
        <tbody>
          {page.items.map((event) => {
            const described = describeEvent(event.type);
            return (
              <tr key={event.id}>
                <td className="cl-nowrap cl-muted">
                  <RelativeTime value={event.occurred_at} />
                </td>
                <td>
                  <ActorLabel name={actorName(event.actor, names)} />
                </td>
                <td>
                  {described.label}
                  <Target target={event.target} names={names} />
                </td>
                <td>
                  <Badge>{described.group}</Badge>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

/** What an event was about, by the name the operator knows it by and linked to its page, where the page read both. */
function Target({ target, names }: { target: AuditEvent["target"]; names: AuditNames }) {
  if (target === null) return null;
  const known: Readonly<Partial<Record<string, Readonly<Record<string, string>>>>> = {
    user: names.users,
    client: names.clients,
    role: names.roles,
    resource_server: names.resourceServers,
  };
  const name = target.type === "connection" ? target.id : known[target.type]?.[target.id];
  if (name === undefined) return null;
  const href = targetHref(target.type, target.id);

  return (
    <>
      {": "}
      {href === null ? name : <Link href={href}>{name}</Link>}
    </>
  );
}

/** A card whose content is on its way. */
function Pending({ title }: { title: string }) {
  return (
    <Card title={title}>
      <span className="cl-skeleton cl-skeleton-rows" />
    </Card>
  );
}

/** "a", "a and b", "a, b and c". */
function listed(words: readonly string[]): string {
  return words.length <= 1 ? (words[0] ?? "") : `${words.slice(0, -1).join(", ")} and ${words.at(-1) ?? ""}`;
}
