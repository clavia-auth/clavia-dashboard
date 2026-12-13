import { Button, Card, EmptyState } from "@/components/clavia";

/** An address that names nothing: deleted, or never there. */
export default function NotFound() {
  return (
    <Card>
      <EmptyState title="Not found" action={<Button href="/">Back to the overview</Button>}>
        It may have been deleted, or the link is wrong. Deletions are in the audit log.
      </EmptyState>
    </Card>
  );
}
