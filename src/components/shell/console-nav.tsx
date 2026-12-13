"use client";

import { Menu, ShieldCheck, X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTheme } from "next-themes";
import { Suspense, use, useState, useSyncExternalStore } from "react";

import type { Attention } from "@/core/attention";

import { ClaviaMark } from "./brand";
import { CommandMenu } from "./command-menu";
import { groupSections, sectionOf, type Section } from "./navigation";
import { SectionIcon } from "./section-icon";

/** What the browser is told about the operator: enough to show them, nothing more. */
export type OperatorSummary = Readonly<{
  name: string;
  email: string | null;
  initials: string;
  picture: string | null;
  /** How they signed in, in words ("a passkey"), or null when the session does not say. */
  signedInWith: string | null;
  multiFactor: boolean;
}>;

/** The sections needing attention, by their address: streamed, so a slow answer never holds the page. */
export type AttentionBySection = Readonly<Partial<Record<string, Attention>>>;

/**
 * The console's navigation: the brand and the deployment's host, Find anything (⌘K), the sections the operator may
 * open in their groups, each with a count where something needs them, and the operator's card. On a narrow screen
 * it is a bar whose sections open behind Menu.
 */
export function ConsoleNav({
  sections,
  attention,
  issuer,
  operator,
}: {
  sections: readonly Section[];
  attention: Promise<AttentionBySection>;
  issuer: string;
  operator: OperatorSummary;
}) {
  const pathname = usePathname();
  const current = sectionOf(pathname, sections);
  const [open, setOpen] = useState(false);

  // A link followed on a phone closes the menu it was in.
  const [shownFor, setShownFor] = useState(pathname);
  if (shownFor !== pathname) {
    setShownFor(pathname);
    setOpen(false);
  }

  return (
    <aside className="cl-nav" data-open={open}>
      <div className="cl-nav-top">
        <Link href="/" className="cl-nav-brand">
          <ClaviaMark />
          <span className="cl-nav-brand-text">
            <span className="cl-nav-brand-name">Clavia</span>
            <span className="cl-nav-brand-host">{issuer}</span>
          </span>
        </Link>
        <button
          type="button"
          className="cl-btn cl-btn-secondary cl-btn-sm cl-nav-toggle"
          aria-expanded={open}
          aria-controls="console-sections"
          onClick={() => setOpen(!open)}
        >
          {open ? <X size={15} aria-hidden="true" /> : <Menu size={15} aria-hidden="true" />}
          Menu
        </button>
      </div>
      <div id="console-sections" className="cl-nav-body">
        <CommandMenu sections={sections} />
        <nav aria-label="Sections" className="cl-nav-sections">
          {groupSections(sections).map((group) => (
            <div key={group.label ?? "home"}>
              {group.label ? (
                <div className="cl-nav-heading" id={`nav-${group.label}`}>
                  {group.label}
                </div>
              ) : null}
              <ul className="cl-nav-group" aria-labelledby={group.label ? `nav-${group.label}` : undefined}>
                {group.sections.map((section) => (
                  <li key={section.href}>
                    <Link
                      href={section.href}
                      className="cl-nav-link"
                      aria-current={current?.href === section.href ? "page" : undefined}
                    >
                      <SectionIcon icon={section.icon} size={17} strokeWidth={1.8} />
                      <span>{section.title}</span>
                      <Suspense fallback={null}>
                        <Flag attention={attention} href={section.href} />
                      </Suspense>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </nav>
        <OperatorCard operator={operator} />
      </div>
    </aside>
  );
}

function Flag({ attention, href }: { attention: Promise<AttentionBySection>; href: string }) {
  const flag = use(attention)[href];
  if (!flag) return null;

  return (
    <span className="cl-nav-flag" title={flag.label}>
      <span aria-hidden="true">{flag.count}</span>
      <span className="cl-sr-only">{flag.label}</span>
    </span>
  );
}

const THEMES = [
  ["light", "Light"],
  ["dark", "Dark"],
  ["system", "System"],
] as const;

const noSubscription = () => () => {};

function OperatorCard({ operator }: { operator: OperatorSummary }) {
  const { theme, setTheme } = useTheme();
  // The theme is the browser's to know: on the server, and until hydration, nothing is pressed.
  const hydrated = useSyncExternalStore(
    noSubscription,
    () => true,
    () => false,
  );
  const [pictureFailed, setPictureFailed] = useState(false);

  return (
    <div className="cl-operator">
      <div className="cl-operator-who">
        <span className="cl-avatar" aria-hidden="true">
          {operator.picture !== null && !pictureFailed ? (
            // eslint-disable-next-line @next/next/no-img-element -- any https host Clavia's userinfo names
            <img src={operator.picture} alt="" onError={() => setPictureFailed(true)} />
          ) : (
            operator.initials
          )}
        </span>
        <span className="cl-operator-name">
          <span>{operator.name}</span>
          {operator.email !== null && operator.email !== operator.name ? (
            <span className="cl-operator-email" title={operator.email}>
              {operator.email}
            </span>
          ) : null}
        </span>
        {/* A plain form: signing out is a POST, and it leaves the dashboard for Clavia. */}
        <form method="post" action="/dashboard/auth/sign-out">
          <button type="submit" className="cl-signout">
            Sign out
          </button>
        </form>
      </div>
      {operator.signedInWith !== null ? (
        <span className={operator.multiFactor ? "cl-operator-how cl-operator-how-mfa" : "cl-operator-how"}>
          {operator.multiFactor ? <ShieldCheck size={14} aria-hidden="true" /> : null}
          Signed in with {operator.signedInWith}
        </span>
      ) : null}
      <div role="group" aria-label="Appearance" className="cl-segmented">
        {THEMES.map(([value, label]) => (
          <button
            key={value}
            type="button"
            aria-pressed={hydrated && (theme ?? "system") === value}
            onClick={() => setTheme(value)}
          >
            {label}
          </button>
        ))}
      </div>
    </div>
  );
}
