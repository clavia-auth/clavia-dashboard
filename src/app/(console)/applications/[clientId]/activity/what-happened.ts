import { describeEvent } from "@/components/audit/describe";
import type { AuditEvent } from "@/core/management/schemas";

import { REFUSALS } from "../../../users/[userId]/activity/what-happened";
import { signInPhrase } from "../../../users/[userId]/sessions/methods";

export { eventMark } from "../../../users/[userId]/activity/what-happened";

/** The names behind the ids an application's events carry, as far as the operator may read them. */
export type ApplicationActivityNames = Readonly<{
  users: Readonly<Record<string, string>>;
  clients: Readonly<Record<string, string>>;
}>;

/** How a token was asked for, in a few words after "Access token for …". */
const GRANTS: Readonly<Record<string, string>> = {
  authorization_code: "after a sign-in",
  refresh_token: "refreshed",
  "urn:ietf:params:oauth:grant-type:device_code": "on a device",
};

/**
 * What an event about an application says, in one line an operator reads without opening it: the tokens it was
 * issued and for whom, the people who signed in through it, what they allowed it, and the changes made to it. A value
 * Clavia sends that this does not know is shown as it came; an id whose name the operator may not read stays an id.
 */
export function whatHappened(
  event: Pick<AuditEvent, "type" | "details" | "actor" | "target">,
  names: ApplicationActivityNames,
): string {
  const details = event.details;
  const text = (key: string): string | null => {
    const value = details[key];
    return typeof value === "string" && value !== "" ? value : null;
  };
  const list = (key: string): string[] => {
    const value = details[key];
    return Array.isArray(value) ? value : typeof value === "string" && value !== "" ? value.split(" ") : [];
  };
  const personId = event.actor.user_id ?? (event.target?.type === "user" ? event.target.id : null);
  const person = personId !== null ? (names.users[personId] ?? personId) : "Someone";
  const scope = list("scope");
  const scopes = scope.length > 0 ? scope.join(" ") : "no scope";
  const forPeople = text("subject_type") === "user";

  switch (event.type) {
    case "token.issued": {
      const audience = text("audience");
      const grant = text("grant_type");
      const what = audience !== null ? `Access token for ${audience}` : "Access token, for sign-in only";
      const whom = event.actor.user_id !== null ? `, for ${person}` : "";
      const how = grant === null ? "" : grant === "client_credentials" ? ", as itself" : ` (${GRANTS[grant] ?? grant})`;
      const refresh = details.refreshable === true ? ", with a refresh token" : "";
      return `${what}${whom}${how}${refresh}`;
    }
    case "token.revoked":
      return text("kind") === "refresh"
        ? `It gave back a refresh token of ${person}: its family is revoked`
        : `It gave back an access token${event.target?.type === "user" ? ` of ${person}` : ""}`;
    case "token.code_replayed":
      return "An authorization code was presented twice: everything it minted is revoked";
    case "token.refresh_replayed":
      return "A refresh token was presented twice: its family is revoked";
    case "authentication.succeeded": {
      const amr = list("amr");
      const connection = text("connection");
      if (amr.includes("ext") && connection !== null) return `${person} signed in through ${connection}`;
      const phrase = signInPhrase(amr);
      return phrase !== null ? `${person} signed in with ${phrase}` : `${person} signed in`;
    }
    case "authentication.failed": {
      const reason = text("reason");
      return `Sign-in refused: ${reason !== null ? (REFUSALS[reason] ?? reason) : "refused"}`;
    }
    case "consent.given":
      return `${person} allowed ${scopes}`;
    case "consent.refused":
      return `${person} turned down ${scopes}`;
    case "consent.withdrawn":
      return `What ${person} allowed it was withdrawn`;
    case "device.approved":
      return `${person} approved a device for ${scopes}`;
    case "device.refused":
      return text("reason") === "no_permission"
        ? `${person}'s device was refused: their roles grant nothing there`
        : `${person} refused a device`;
    case "client.created": {
      const by =
        text("registered_with") !== null || event.actor.kind === "application" ? "Registered itself" : "Created";
      return details.first_party === false ? `${by}, as a third-party application` : by;
    }
    case "client.updated": {
      const fields = list("fields");
      if (fields.length === 1 && fields[0] === "logo")
        return details.removed === true ? "Logo removed" : "Logo changed";
      if (fields.length === 1 && fields[0] === "connections") {
        const connections = list("connections");
        return connections.length === 0
          ? "Sign-in methods: none offered"
          : `Sign-in methods set to ${connections.join(", ")}`;
      }
      return fields.length > 0 ? `Changed ${fields.join(", ")}` : "Changed";
    }
    case "client.secret_rotated":
      return "Client secret rotated: the old one no longer works";
    case "client.granted": {
      const audience = text("audience") ?? "an API";
      const previous = text("previous_scope");
      const verb = previous === null ? "Granted" : "Grant changed on";
      return `${verb} ${audience}, ${forPeople ? "for people" : "as itself"}: ${scopes}`;
    }
    case "client.grant_revoked":
      return `Access to ${text("audience") ?? "an API"} removed, ${forPeople ? "for people" : "as itself"}`;
    case "client.deleted":
      return "Deleted";
    default:
      return describeEvent(event.type).label;
  }
}

/**
 * Who acted, when it was not the application nor someone acting through it: an operator, another application, a
 * directory, or Clavia itself (a shell command, or something it did on its own). Null when the sentence already says
 * who.
 */
export function byWhom(
  event: Pick<AuditEvent, "actor" | "target">,
  clientId: string,
  names: ApplicationActivityNames,
): string | null {
  const { actor } = event;
  // Through the application, or the person the sentence is about (a sign-in): the sentence says who.
  if (actor.client_id === clientId) return null;
  if (actor.user_id !== null && event.target?.type === "user" && event.target.id === actor.user_id) return null;
  switch (actor.kind) {
    case "person":
      return actor.user_id === null ? null : `By ${names.users[actor.user_id] ?? actor.user_id}`;
    case "application":
      return actor.client_id !== null ? `By ${names.clients[actor.client_id] ?? actor.client_id}` : "By an application";
    case "provisioning":
      return "By a directory";
    case "system":
      return "By Clavia";
    case "anonymous":
      return null;
  }
}
