/**
 * What stands in a page's place while it streams in: blocks the size of what comes, in the page's own frame, so
 * nothing moves when it arrives. They hold still: a page that loads fast should not flash.
 */

/** A page's head (its title, a line under it) and the card its content comes in. */
export function PageSkeleton() {
  return (
    <div className="cl-loading" aria-busy="true" aria-label="Loading">
      <div className="cl-head">
        <div className="cl-head-text">
          <span className="cl-skeleton cl-skeleton-heading" />
          <span className="cl-skeleton cl-skeleton-line" />
        </div>
      </div>
      <section className="cl-card">
        <span className="cl-skeleton cl-skeleton-page" />
      </section>
    </div>
  );
}

/** A table's rows while they stream in, inside a flush card: a bar per cell, the first one the widest. */
export function TableSkeleton({ columns, rows }: { columns: number; rows: number }) {
  return (
    <div className="cl-skeleton-table" aria-busy="true" aria-label="Loading">
      {Array.from({ length: rows }, (_, row) => (
        <div key={row} className="cl-skeleton-table-row">
          {Array.from({ length: columns }, (_, column) => (
            <span key={column} className="cl-skeleton cl-skeleton-cell" />
          ))}
        </div>
      ))}
    </div>
  );
}
