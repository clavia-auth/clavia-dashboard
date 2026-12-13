"use client";

import { usePathname } from "next/navigation";

import { Tabs, type TabItem } from "@/components/clavia";

import { currentTab } from "./current-tab";

/** A thing's tabs, the open one marked from the address. */
export function PageTabs({ items, label }: { items: readonly Omit<TabItem, "current">[]; label?: string }) {
  const open = currentTab(
    usePathname(),
    items.map((item) => item.href),
  );

  return <Tabs label={label} items={items.map((item) => ({ ...item, current: item.href === open }))} />;
}
