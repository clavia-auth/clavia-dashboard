"use client";

import { ChevronDown } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";

export type MoreMenuItem = Readonly<{
  label: string;
  onSelect: () => void;
  /** It destroys, revokes, deletes or switches off: shown last, in red, below a line. */
  danger?: boolean;
  /** Why it cannot be taken now; the item is then shown, disabled, with this beside it. */
  disabledReason?: string;
}>;

/**
 * Every thing's actions beyond its one visible action, in a menu: the ordinary ones first, then, below a line, the
 * destructive ones in red. Each item opens its confirmation; none acts on its own. Arrow keys, Home and End move
 * between items, Escape and Tab close it, and the focus goes back to the button.
 */
export function MoreMenu({ label = "More", items }: { label?: string; items: readonly MoreMenuItem[] }) {
  const [open, setOpen] = useState(false);
  const menuId = useId();
  const button = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const ordered = [...items.filter((item) => !item.danger), ...items.filter((item) => item.danger)];
  const firstDanger = ordered.findIndex((item) => item.danger);

  useEffect(() => {
    if (!open) return;
    menu.current?.querySelector<HTMLButtonElement>("[role=menuitem]:not([disabled])")?.focus();
    const outside = (event: PointerEvent) => {
      if (!menu.current?.contains(event.target as Node) && !button.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, [open]);

  function close(focusButton: boolean) {
    setOpen(false);
    if (focusButton) button.current?.focus();
  }

  function onKeyDown(event: React.KeyboardEvent) {
    const enabled = [...(menu.current?.querySelectorAll<HTMLButtonElement>("[role=menuitem]:not([disabled])") ?? [])];
    const at = enabled.indexOf(document.activeElement as HTMLButtonElement);
    const move = (to: number) => enabled[(to + enabled.length) % enabled.length]?.focus();
    if (event.key === "ArrowDown") move(at + 1);
    else if (event.key === "ArrowUp") move(at - 1);
    else if (event.key === "Home") move(0);
    else if (event.key === "End") move(enabled.length - 1);
    else if (event.key === "Escape") close(true);
    else if (event.key === "Tab") close(false);
    else return;
    if (event.key !== "Tab") event.preventDefault();
  }

  if (items.length === 0) return null;

  return (
    <div className="cl-more">
      <button
        ref={button}
        type="button"
        className="cl-btn cl-btn-secondary"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        onClick={() => setOpen(!open)}
      >
        {label}
        <ChevronDown size={15} aria-hidden="true" />
      </button>
      {open ? (
        <div ref={menu} id={menuId} role="menu" aria-label={label} className="cl-menu" onKeyDown={onKeyDown}>
          {ordered.map((item, index) => (
            <div key={item.label} role="none">
              {index === firstDanger && index > 0 ? <div role="separator" className="cl-menu-separator" /> : null}
              <button
                type="button"
                role="menuitem"
                className={item.danger ? "cl-menu-item cl-menu-item-danger" : "cl-menu-item"}
                disabled={item.disabledReason !== undefined}
                aria-describedby={item.disabledReason !== undefined ? `${menuId}-${index}` : undefined}
                onClick={() => {
                  close(true);
                  item.onSelect();
                }}
              >
                {item.label}
                {item.disabledReason !== undefined ? (
                  <span id={`${menuId}-${index}`} className="cl-menu-reason">
                    {item.disabledReason}
                  </span>
                ) : null}
              </button>
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}
