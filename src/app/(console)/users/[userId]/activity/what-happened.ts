import { describeEvent } from "@/components/audit/describe";
import type { AuditEvent } from "@/core/management/schemas";

import { signInPhrase } from "../sessions/methods";

/** The names behind the ids a user's events carry, as far as the operator may read them. */
export type ActivityNames = Readonly<{
  users: Readonly<Record<string, string>>;
  clients: Readonly<Record<string, string>>;
  roles: Readonly<Record<string, string>>;
}>;

/** How an event shows in the Event column: a sign-in and a refusal as states, everything else as a fact. */
export type EventMark =
  | Readonly<{ kind: "state"; state: "in-place" | "attention"; label: string }>
  | Readonly<{ kind: "fact"; label: string }>;

export function eventMark(event: Pick<AuditEvent, "type" | "outcome">): EventMark {
  if (event.type === "authentication.succeeded") return { kind: "state", state: "in-place", label: "Signed in" };
  if (event.type === "authentication.failed") return { kind: "state", state: "attention", label: "Refused" };
  if (event.outcome === "failure" || describeEvent(event.type).tone === "danger") {
    return { kind: "state", state: "attention", label: describeEvent(event.type).label };
  }

  return { kind: "fact", label: describeEvent(event.type).label };
}

/** Why a sign-in was refused (Clavia's `SignInRefusal`), in a few words. */
export const REFUSALS: Readonly<Record<string, string>> = {
  throttled: "Too many attempts",
  unknown_account: "No such account",
  wrong_password: "Wrong password",
  wrong_second_factor: "Wrong second factor",
  unknown_passkey: "A passkey Clavia does not know",
  invalid_passkey: "The passkey did not verify",
  passkey_counter_regressed: "The passkey's counter went back: it may be cloned",
  wrong_code: "Wrong code",
  cancelled: "Turned down at the provider",
  started_in_another_browser: "Finished in another browser",
  expired: "Took too long",
  provider_failed: "The provider failed",
  no_verified_email: "The provider vouched for no address",
  address_already_used: "The address belongs to another account",
  account_disabled: "The account is deactivated",
  email_not_verified: "The address is not confirmed",
  not_available: "The application does not offer that connection",
  not_provisioned: "Not provisioned by the directory",
};

/** Why a session ended (Clavia's `SessionEndReason`). */
const ENDINGS: Readonly<Record<string, string>> = {
  signed_out: "Signed out",
  rp_initiated_logout: "Signed out from an application",
  ended_everywhere: "Signed out everywhere",
  ended_by_operator: "Ended by an operator",
  password_reset: "Ended by a password reset",
};

/**
 * What an event says, in one line an operator reads without opening it: the factors of a sign-in, the reason of a
 * refusal, the passkey or the role it is about. A value Clavia sends that this does not know is shown as it came;
 * an id whose name the operator may not read stays an id.
 */
export function whatHappened(event: Pick<AuditEvent, "type" | "details" | "actor">, names: ActivityNames): string {
  const details = event.details;
  const text = (key: string): string | null => {
    const value = details[key];
    return typeof value === "string" && value !== "" ? value : null;
  };
  const list = (key: string): string[] => {
    const value = details[key];
    return Array.isArray(value) ? value : typeof value === "string" && value !== "" ? value.split(" ") : [];
  };
  const client =
    event.actor.client_id !== null ? (names.clients[event.actor.client_id] ?? event.actor.client_id) : null;
  const to = client !== null ? `, to ${client}` : "";
  const roles = (key: string) => list(key).map((id) => names.roles[id] ?? id);
  const named = text("name");
  const passkey = named !== null ? `the passkey “${named}”` : "a passkey";

  switch (event.type) {
    case "authentication.succeeded": {
      const amr = list("amr");
      const connection = text("connection");
      if (amr.includes("ext") && connection !== null) return `Through ${connection}${to}`;
      const phrase = signInPhrase(amr);
      return phrase !== null ? `With ${phrase}${to}` : `Signed in${to}`;
    }
    case "authentication.failed": {
      const reason = text("reason");
      return `${reason !== null ? (REFUSALS[reason] ?? reason) : "Refused"}${client !== null ? `, ${client}` : ""}`;
    }
    case "session.stepped_up": {
      const phrase = signInPhrase(list("added"));
      return phrase !== null ? `Gave ${phrase} as a second step` : "Gave a second step";
    }
    case "session.ended": {
      const reason = text("reason");
      return reason !== null ? (ENDINGS[reason] ?? reason) : "Session ended";
    }
    case "mfa.enrolled":
      return "Set up an authenticator app";
    case "mfa.removed":
      return details.reset === true ? "Authenticator app and recovery codes reset" : "Turned the authenticator app off";
    case "passkey.registered":
      return `Added ${passkey}${details.synced === true ? ", synced" : ""}`;
    case "passkey.renamed":
      return named !== null ? `Renamed a passkey “${named}”` : "Renamed a passkey";
    case "passkey.removed":
      return `Removed ${passkey}`;
    case "passkey.counter_regressed":
      return `Signed with ${passkey} whose counter went back: it may be cloned`;
    case "consent.withdrawn": {
      const id = text("client_id");
      return id !== null ? `What ${names.clients[id] ?? id} was allowed, withdrawn` : "Consent withdrawn";
    }
    case "user.created":
    case "user.signed_up": {
      const connection = text("connection");
      const verb = event.type === "user.created" ? "Account created" : "Signed up";
      return connection !== null ? `${verb} in ${connection}` : verb;
    }
    case "user.updated": {
      const fields = list("fields");
      const changed = fields.length > 0 ? `Changed ${fields.join(", ")}` : "Changed";
      return details.deactivated === true ? `${changed}; deactivated` : changed;
    }
    case "user.roles_changed": {
      const given = roles("given");
      const taken = roles("taken");
      if (given.length > 0) return `Given ${given.join(", ")}`;
      if (taken.length > 0) return `${taken.join(", ")} taken away`;
      const all = roles("roles");
      return all.length > 0 ? `Roles set to ${all.join(", ")}` : "Every role taken away";
    }
    case "user.password_link_sent":
      return text("kind") === "invitation" ? "Invited to choose a password" : "Sent a password reset link";
    case "user.password_reset":
      return "Chose a new password from a reset link";
    case "user.password_removed":
      return "Removed the password: passkeys only";
    case "user.email_verified":
      return "Confirmed the address";
    case "user.identity_unlinked": {
      const connection = text("connection");
      return connection !== null ? `${connection} account unlinked` : "Linked account unlinked";
    }
    default:
      return describeEvent(event.type).label;
  }
}

/**
 * Who acted, when it was not the person: an operator, a directory, an application, the console. Null for the person
 * themselves and for nobody known yet (a refused sign-in).
 */
export function byWhom(event: Pick<AuditEvent, "actor">, userId: string, names: ActivityNames): string | null {
  const { actor } = event;
  switch (actor.kind) {
    case "person":
      return actor.user_id === null || actor.user_id === userId
        ? null
        : `By ${names.users[actor.user_id] ?? actor.user_id}`;
    case "application":
      return actor.client_id !== null ? `By ${names.clients[actor.client_id] ?? actor.client_id}` : "By an application";
    case "provisioning":
      return "By a directory";
    case "system":
      return "By the console";
    case "anonymous":
      return null;
  }
}
