import { Button, Card, EmptyState } from "@/components/clavia";
import type { ManagementScope } from "@/core/management/schemas";

/** What a page shows where the operator's roles do not reach: what is missing, by name, and a way back. */
export function Restricted({ scope, what }: { scope: ManagementScope; what: string }) {
  return (
    <Card>
      <EmptyState title={`You can't see ${what}`} action={<Button href="/">Back to the overview</Button>}>
        Your roles on the Management API do not grant <code className="cl-word">{scope}</code>. Ask an administrator for
        a role that does, then sign in again.
      </EmptyState>
    </Card>
  );
}
