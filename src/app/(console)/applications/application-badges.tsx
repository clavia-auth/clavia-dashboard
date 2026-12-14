import { Badge, StatusChip } from "@/components/clavia";
import type { Client } from "@/core/management/schemas";

import { type Fact, factsOf } from "./facts";

/**
 * What an application is, at a glance: whether it keeps a secret and whether it is yours, as badges; and, when nobody
 * vetted it, that it needs attention, as a chip. The list explains each under its table.
 */
export function ApplicationBadges({
  client,
}: {
  client: Pick<Client, "client_type" | "is_first_party" | "registration">;
}) {
  return (
    <span className="cl-badges">
      {factsOf(client).map((fact) => (
        <FactMark key={fact} fact={fact} />
      ))}
    </span>
  );
}

/** One fact as it is drawn: a badge, or the attention chip for an application nobody vetted. */
export function FactMark({ fact }: { fact: Fact }) {
  return fact === "Unvetted" ? <StatusChip state="attention">Unvetted</StatusChip> : <Badge>{fact}</Badge>;
}
