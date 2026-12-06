import { Badge } from "@/components/ui/badge";
import type { Client } from "@/core/management/schemas";

/**
 * What kind of client it is, at a glance: who it belongs to, whether it keeps a secret, and whether anybody vetted
 * it (an application that registered itself with no initial access token, which nobody has checked).
 */
export function ApplicationBadges({ client }: { client: Client }) {
  return (
    <span className="flex flex-wrap gap-1.5">
      <Badge variant="secondary">{client.client_type === "confidential" ? "Confidential" : "Public"}</Badge>
      {client.registration?.access === "open" ? (
        <Badge
          variant="outline"
          className="border-destructive/50 text-destructive"
          title="It registered itself with no initial access token: nobody has checked it."
        >
          Unvetted
        </Badge>
      ) : null}
      {client.is_first_party ? null : (
        <Badge variant="outline" className="border-gold/50 text-gold-foreground">
          Third-party
        </Badge>
      )}
    </span>
  );
}
