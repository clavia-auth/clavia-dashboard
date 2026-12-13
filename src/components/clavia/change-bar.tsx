"use client";

/**
 * The unsaved changes of a settings page and what saving them will do, in one or two sentences. It appears with
 * the first change and sticks to the bottom of the window, so a change at the top of a long page is never out of sight:
 * place it last in the page's content column. Saving a change that can break something live goes through a
 * ConsequenceDialog first.
 */
export function ChangeBar({
  title,
  children,
  saveLabel = "Save",
  discardLabel = "Discard",
  saving,
  onSave,
  onDiscard,
}: {
  title: React.ReactNode;
  children?: React.ReactNode;
  saveLabel?: string;
  discardLabel?: string;
  saving?: boolean;
  onSave?: () => void;
  onDiscard?: () => void;
}) {
  return (
    <div role="status" className="cl-bar">
      <div className="cl-bar-text">
        <span className="cl-bar-title">{title}</span>
        {children ? <span className="cl-bar-body">{children}</span> : null}
      </div>
      <button type="button" className="cl-btn cl-btn-quiet" onClick={onDiscard} disabled={saving}>
        {discardLabel}
      </button>
      <button type="button" className="cl-btn cl-btn-save" onClick={onSave} disabled={saving} aria-busy={saving}>
        {saveLabel}
      </button>
    </div>
  );
}
