"use client";

import { Search as SearchIcon } from "lucide-react";
import { useEffect, useId, useState, useTransition } from "react";

import { useActionFeedback } from "@/components/app/use-action-feedback";
import { Button, Modal } from "@/components/clavia";
import { type ActionState, IDLE } from "@/server/action-state";

import { findUsers, type UserMatch } from "./find-people";

/** What a picker of people says, and what it does with the people chosen. */
export type PeoplePickerContent = Readonly<{
  /** The button that opens it: "Add holders…". */
  opens: string;
  title: string;
  intro: string;
  /** The button that does it: "Give role". */
  confirmLabel: string;
  /** A server action bound to what the people are given or added to, taking their ids. */
  give: (userIds: string[]) => Promise<ActionState>;
}>;

/** Find people by address and choose several at once: a role's holders, an organization's members. */
export function PeoplePicker(content: PeoplePickerContent) {
  const titleId = useId();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  return (
    <>
      <Button size="sm" aria-haspopup="dialog" onClick={() => setOpen(true)}>
        {content.opens}
      </Button>
      <Modal open={open} onDismiss={busy ? undefined : () => setOpen(false)} labelledBy={titleId}>
        <Pick titleId={titleId} {...content} onBusy={setBusy} onClose={() => setOpen(false)} />
      </Modal>
    </>
  );
}

/** The picker, mounted with each opening, so last time's search and choice are gone. */
function Pick({
  titleId,
  title,
  intro,
  confirmLabel,
  give,
  onBusy,
  onClose,
}: PeoplePickerContent & { titleId: string; onBusy: (busy: boolean) => void; onClose: () => void }) {
  const [search, setSearch] = useState("");
  const [matches, setMatches] = useState<readonly UserMatch[]>([]);
  const [chosen, setChosen] = useState<ReadonlyMap<string, UserMatch>>(new Map());
  const [searching, startSearch] = useTransition();
  const [state, setState] = useState<ActionState>(IDLE);
  const [giving, startGiving] = useTransition();
  useActionFeedback(state, onClose);
  useEffect(() => onBusy(giving), [giving, onBusy]);

  useEffect(() => {
    const timer = setTimeout(() => startSearch(async () => setMatches(await findUsers(search))), 200);

    return () => clearTimeout(timer);
  }, [search]);

  const toggle = (user: UserMatch, on: boolean) =>
    setChosen((current) => {
      const next = new Map(current);
      if (on) next.set(user.id, user);
      else next.delete(user.id);

      return next;
    });
  // Who is chosen stays in view while the search moves on.
  const shown = [...chosen.values(), ...matches.filter((user) => !chosen.has(user.id))];
  const query = search.trim();

  return (
    <div className="cl-dialog">
      <div className="cl-dialog-head">
        <h2 id={titleId} className="cl-dialog-title">
          {title}
        </h2>
        <p className="cl-dialog-intro">{intro}</p>
      </div>
      <div className="cl-dialog-body">
        {/* Its own block: in the dialog's column a search would take its flex basis as a height. */}
        <div>
          <div className="cl-search">
            <SearchIcon size={15} aria-hidden="true" />
            <input
              className="cl-input"
              type="search"
              aria-label="Search by email"
              placeholder="Search by email"
              autoComplete="off"
              maxLength={200}
              value={search}
              aria-busy={searching}
              onChange={(event) => setSearch(event.target.value)}
              data-autofocus
            />
          </div>
        </div>
        {shown.length > 0 ? (
          <fieldset className="cl-options" disabled={giving}>
            <legend className="cl-sr-only">People</legend>
            {shown.map((user) => (
              <label key={user.id} className="cl-option">
                <input
                  type="checkbox"
                  checked={chosen.has(user.id)}
                  onChange={(event) => toggle(user, event.target.checked)}
                />
                <span>
                  <span className="cl-strong">{user.name ?? user.email}</span>
                  {user.name !== null ? <span className="cl-sub">{user.email}</span> : null}
                </span>
              </label>
            ))}
          </fieldset>
        ) : null}
        <p role="status" className="cl-field-help">
          {searching
            ? "Searching…"
            : query === ""
              ? chosen.size === 0
                ? "Type part of an address to find people."
                : ""
              : matches.length === 0
                ? `Nobody's email contains “${query}”.`
                : ""}
        </p>
      </div>
      <div className="cl-dialog-foot">
        <span aria-live="polite">{chosen.size === 1 ? "1 person chosen" : `${chosen.size} people chosen`}</span>
        <div className="cl-dialog-actions">
          <Button disabled={giving} onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant="primary"
            disabled={chosen.size === 0 || giving}
            aria-busy={giving}
            onClick={() => startGiving(async () => setState(await give([...chosen.keys()])))}
          >
            {confirmLabel}
          </Button>
        </div>
      </div>
    </div>
  );
}
