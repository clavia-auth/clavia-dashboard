"use client";

import { useEffect, useRef } from "react";

/**
 * A modal on the browser's own `<dialog>`: the page behind is inert, focus stays inside, and the backdrop dims the
 * page. Escape calls `onDismiss`; without `onDismiss` Escape does nothing, for what must not close by accident (a
 * secret not yet stored). Opening focuses the content's `[data-autofocus]` element: for a confirmation, Cancel.
 * The content mounts with each opening, so its state starts afresh.
 */
export function Modal({
  open,
  onDismiss,
  labelledBy,
  className,
  children,
}: {
  open: boolean;
  onDismiss?: () => void;
  labelledBy?: string;
  /** A modifier of the frame, such as the finder's, which sits higher and wider. */
  className?: string;
  children: React.ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
      dialog.querySelector<HTMLElement>("[data-autofocus]")?.focus();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  return (
    <dialog
      ref={ref}
      className={className ? `cl-modal ${className}` : "cl-modal"}
      aria-labelledby={labelledBy}
      onCancel={(event) => {
        // Escape. The dialog stays open until the page says otherwise.
        event.preventDefault();
        onDismiss?.();
      }}
    >
      {open ? children : null}
    </dialog>
  );
}
