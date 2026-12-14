import { Card } from "@/components/clavia";
import { KIND_LABELS } from "@/core/connections";
import type { User } from "@/core/management/schemas";

import type { AccountConnection } from "./data";
import { signInElsewhere } from "./words";

/**
 * How a person outside a pool signs in, in the Password card's place: an account of the built-in `email` connection,
 * or of another provider (social, OpenID Connect, SAML), has no password that counts (`takesPassword`), so nothing to
 * act on here, but the Profile tab still says how they get in. The description names the connection and a passkey or
 * an authenticator app (`signInElsewhere`); the facts are the connection and its kind, then the last sign-in while a
 * session is open (`lastSignIn`, streamed by the page as the fact's `<dt>` and `<dd>`, or nothing).
 */
export function SignInCard({
  user,
  connection,
  lastSignIn,
}: {
  user: User;
  connection: AccountConnection | null;
  lastSignIn?: React.ReactNode;
}) {
  return (
    <Card title="Sign-in" description={signInElsewhere(user, connection)}>
      <dl className="cl-facts">
        <dt>Sign-in method</dt>
        <dd>
          {connection === null ? user.connection : `${connection.display_name} (${KIND_LABELS[connection.strategy]})`}
        </dd>
        {lastSignIn}
      </dl>
    </Card>
  );
}
