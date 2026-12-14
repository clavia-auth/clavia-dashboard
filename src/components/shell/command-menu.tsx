"use client";

import { Search } from "lucide-react";
import type { Route } from "next";
import { useRouter } from "next/navigation";
import { useEffect, useId, useMemo, useRef, useState } from "react";

import { findAnything } from "@/app/(console)/find";
import { Modal } from "@/components/clavia";
import { type FinderGroup, isSearchable, pagesMatching } from "@/core/finder";

import type { Section } from "./navigation";
import { SectionIcon } from "./section-icon";

type Option = Readonly<{
  id: string;
  title: string;
  detail: string;
  href: string;
  /** An action on the item above it, which opens its confirmation there. */
  action: boolean;
  icon?: Section["icon"];
}>;

type Group = Readonly<{ label: string; options: readonly Option[]; failed?: boolean }>;

/**
 * Find anything (⌘K / Ctrl+K): people, applications, APIs, roles and pages in one field, with the actions on a
 * person or an application the operator may take. An action opens its confirmation on the item's page; nothing is
 * done from here. A combobox: the field keeps the focus, the arrow keys move through the results, Enter opens one,
 * Escape closes.
 */
export function CommandMenu({ sections }: { sections: readonly Section[] }) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() === "k" && (event.metaKey || event.ctrlKey)) {
        event.preventDefault();
        setOpen((value) => !value);
      }
    };
    document.addEventListener("keydown", onKeyDown);

    return () => document.removeEventListener("keydown", onKeyDown);
  }, []);

  return (
    <>
      {/* Named by its label, the same on a phone, where only the icon shows; the shortcut is in aria-keyshortcuts. */}
      <button
        type="button"
        className="cl-find"
        aria-label="Find anything"
        aria-keyshortcuts="Meta+K Control+K"
        onClick={() => setOpen(true)}
      >
        <Search size={15} aria-hidden="true" />
        <span>Find anything</span>
        <kbd>⌘K</kbd>
      </button>
      <Modal open={open} onDismiss={() => setOpen(false)} labelledBy="finder-title" className="cl-modal-finder">
        <Finder sections={sections} close={() => setOpen(false)} />
      </Modal>
    </>
  );
}

/** The finder's content: mounted with each opening, so it starts empty. */
function Finder({ sections, close }: { sections: readonly Section[]; close: () => void }) {
  const router = useRouter();
  const listId = useId();
  const [query, setQuery] = useState("");
  const [found, setFound] = useState<readonly FinderGroup[]>([]);
  const [searching, setSearching] = useState(false);
  const [active, setActive] = useState(0);
  const asked = useRef(0);

  // The API's answer for what was typed last: a slower answer to an earlier query never replaces it.
  useEffect(() => {
    if (!isSearchable(query)) return;
    const ask = ++asked.current;
    const timer = setTimeout(async () => {
      setSearching(true);
      try {
        const groups = await findAnything(query);
        if (ask === asked.current) setFound(groups);
      } finally {
        if (ask === asked.current) setSearching(false);
      }
    }, 200);
    return () => clearTimeout(timer);
  }, [query]);

  const groups = useMemo<Group[]>(() => {
    const searched = isSearchable(query) ? found : [];
    const fromApi = searched.map((group, g) => ({
      label: group.label,
      failed: group.failed,
      options: group.items.flatMap((item, i) => [
        { id: `${listId}-${g}-${i}`, title: item.title, detail: item.detail, href: item.href, action: false },
        ...item.actions.map((action, a) => ({
          id: `${listId}-${g}-${i}-${a}`,
          title: action.label,
          detail: "Opens the confirmation",
          href: action.href,
          action: true,
        })),
      ]),
    }));
    const pages = (query.trim() === "" ? sections : pagesMatching(query, sections)).map((section, i) => ({
      id: `${listId}-page-${i}`,
      title: section.title,
      detail: section.description,
      href: section.href,
      action: false,
      icon: section.icon,
    }));

    return [...fromApi, ...(pages.length > 0 ? [{ label: "Pages", options: pages }] : [])];
  }, [found, listId, query, sections]);

  const options = groups.flatMap((group) => group.options);
  const current = options[Math.min(active, options.length - 1)];

  function go(option: Option | undefined) {
    if (!option) return;
    close();
    router.push(option.href as Route);
  }

  function onKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    const last = options.length - 1;
    if (event.key === "ArrowDown") setActive((at) => (at >= last ? 0 : at + 1));
    else if (event.key === "ArrowUp") setActive((at) => (at <= 0 ? last : at - 1));
    else if (event.key === "Enter") go(current);
    else return;
    event.preventDefault();
  }

  useEffect(() => {
    if (current) document.getElementById(current.id)?.scrollIntoView({ block: "nearest" });
  }, [current]);

  return (
    <div className="cl-dialog cl-finder">
      <h2 id="finder-title" className="cl-sr-only">
        Find anything
      </h2>
      <div className="cl-finder-field">
        <Search size={18} aria-hidden="true" />
        <input
          className="cl-finder-input"
          role="combobox"
          aria-label="Find a person, an application, an API, a role or a page"
          aria-expanded={options.length > 0}
          aria-controls={listId}
          aria-activedescendant={current?.id}
          aria-autocomplete="list"
          autoComplete="off"
          spellCheck={false}
          data-autofocus
          placeholder="A person's address, an application, an API, a role, a page…"
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setActive(0);
          }}
          onKeyDown={onKeyDown}
        />
        <kbd>esc</kbd>
      </div>
      <div id={listId} role="listbox" aria-label="Results" className="cl-finder-list">
        {groups.map((group) => (
          <div key={group.label} role="group" aria-label={group.label}>
            <div className="cl-finder-group" aria-hidden="true">
              {group.label}
            </div>
            {group.failed ? <p className="cl-finder-note">Could not search {group.label.toLowerCase()} now.</p> : null}
            {group.options.map((option) => (
              <div
                key={option.id}
                id={option.id}
                role="option"
                aria-selected={option.id === current?.id}
                className={option.action ? "cl-finder-option cl-finder-action" : "cl-finder-option"}
                onPointerMove={() => setActive(options.indexOf(option))}
                onClick={() => go(option)}
              >
                {option.icon ? <SectionIcon icon={option.icon} size={16} strokeWidth={1.8} /> : null}
                <span className="cl-finder-text">
                  <span className="cl-finder-title">{option.title}</span>
                  <span className="cl-finder-detail">{option.detail}</span>
                </span>
              </div>
            ))}
          </div>
        ))}
        {options.length === 0 && !searching ? (
          <p className="cl-finder-note">Nothing matches “{query.trim()}”.</p>
        ) : null}
      </div>
      <div className="cl-dialog-foot">
        <span role="status">{searching ? "Searching…" : "↑ ↓ to move · ↵ to open"}</span>
        <span>People by address, applications, APIs, roles and pages</span>
      </div>
    </div>
  );
}
