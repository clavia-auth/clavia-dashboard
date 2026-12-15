/** A view of the API's authorization, read from the decision engine: the views stay, the card waits. */
export default function Loading() {
  return (
    <section className="cl-card" aria-busy="true" aria-label="Loading">
      <div className="cl-card-body">
        <span className="cl-skeleton cl-skeleton-title" />
        <span className="cl-skeleton cl-skeleton-editor" />
      </div>
    </section>
  );
}
