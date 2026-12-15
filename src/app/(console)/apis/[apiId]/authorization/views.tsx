"use client";

import type { Route } from "next";
import Link from "next/link";
import { usePathname } from "next/navigation";

import { currentTab } from "@/components/app/current-tab";

/**
 * The views of an API's fine-grained authorization, as one segmented choice under the API's tabs rather than a second
 * row of tabs: each view is a link with its own address, the open one marked from it.
 */
export function AuthorizationViews({ base }: { base: string }) {
  const views = [
    { label: "Model", href: base },
    { label: "Versions", href: `${base}/versions` },
    { label: "Relationships", href: `${base}/relationships` },
    { label: "Try a decision", href: `${base}/decisions` },
  ];
  const open = currentTab(
    usePathname(),
    views.map((view) => view.href),
  );

  return (
    <nav className="cl-segmented cl-views" aria-label="Fine-grained authorization">
      {views.map((view) => (
        <Link key={view.href} href={view.href as Route} aria-current={view.href === open ? "page" : undefined}>
          {view.label}
        </Link>
      ))}
    </nav>
  );
}
