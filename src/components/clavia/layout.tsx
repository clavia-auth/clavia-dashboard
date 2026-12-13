import { Check, Info, TriangleAlert } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";

/**
 * One subject: a head that says what it is for, a body, and a foot for its one action. `actions` sit in the head
 * for what applies to the whole card; `flush` lets a table run edge to edge. Never nest cards.
 */
export function Card({
  title,
  description,
  actions,
  footer,
  flush,
  children,
}: {
  title?: React.ReactNode;
  description?: React.ReactNode;
  actions?: React.ReactNode;
  footer?: React.ReactNode;
  flush?: boolean;
  children?: React.ReactNode;
}) {
  return (
    <section className="cl-card">
      {title || description || actions ? (
        <div className="cl-card-head">
          <div className="cl-card-heading">
            {title ? <h2 className="cl-card-title">{title}</h2> : null}
            {description ? <p className="cl-card-desc">{description}</p> : null}
          </div>
          {actions ?? null}
        </div>
      ) : null}
      <div className={flush ? "cl-card-body cl-flush" : "cl-card-body"}>{children}</div>
      {footer ? <div className="cl-card-foot">{footer}</div> : null}
    </section>
  );
}

export type TabItem = { label: React.ReactNode; href: Route; count?: number | string; current?: boolean };

/**
 * The sections of one thing, as links, each with its own address. The same tabs in the same order for every thing
 * of one kind, Activity last; a tab that does not apply is left out, never disabled.
 */
export function Tabs({ items, label = "Sections" }: { items: TabItem[]; label?: string }) {
  return (
    <nav className="cl-tabs" aria-label={label}>
      {items.map((item) => (
        <Link key={item.href} href={item.href} className="cl-tab" aria-current={item.current ? "page" : undefined}>
          {item.label}
          {item.count !== undefined && item.count !== "" ? <span className="cl-tab-count">{item.count}</span> : null}
        </Link>
      ))}
    </nav>
  );
}

export type NoticeTone = "info" | "attention" | "danger" | "ok";

const NOTICE_ICONS = { info: Info, attention: TriangleAlert, danger: TriangleAlert, ok: Check } as const;

/**
 * Something true now that the operator should know before acting here: a title that states the fact, then what it
 * means and the one thing to do. A form the operator's roles cannot change gets an `info` notice naming the scope.
 */
export function Notice({
  tone = "info",
  title,
  action,
  children,
}: {
  tone?: NoticeTone;
  title?: React.ReactNode;
  action?: React.ReactNode;
  children?: React.ReactNode;
}) {
  const Icon = NOTICE_ICONS[tone];
  return (
    <div
      role={tone === "danger" ? "alert" : "note"}
      className={tone === "info" ? "cl-notice" : `cl-notice cl-notice-${tone}`}
    >
      <Icon size={16} strokeWidth={2.2} aria-hidden="true" />
      <div className="cl-notice-text">
        {title ? <span className="cl-notice-title">{title}</span> : null}
        {children ? <span>{children}</span> : null}
      </div>
      {action ? <div className="cl-notice-action">{action}</div> : null}
    </div>
  );
}

/** Why a list is empty, and the one way to fill it when the operator can. */
export function EmptyState({
  title,
  action,
  children,
}: {
  title: React.ReactNode;
  action?: React.ReactNode;
  children?: React.ReactNode;
}) {
  return (
    <div className="cl-empty">
      <h3 className="cl-empty-title">{title}</h3>
      {children ? <p className="cl-empty-text">{children}</p> : null}
      {action ?? null}
    </div>
  );
}
