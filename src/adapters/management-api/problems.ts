import type { ManagementError as CoreManagementError } from "@clavia-auth/core/management";

import { type FieldProblem, ManagementError } from "@/core/management/errors";

/**
 * What a 409 means for the operation that got it: a uniqueness or state `conflict`, or, for an update Clavia works out
 * from the record as it first read it and then refuses to save over a change made meanwhile (`PATCH` of a client or
 * a connection, clavia-auth/clavia#472), that the record `changed`.
 */
export type ConflictMeaning = "conflict" | "changed";

/**
 * Clavia's refusal, as `@clavia-auth/core/management` reports it (the RFC 9457 problem document, or the RFC 6750
 * bearer error and its `WWW-Authenticate` challenge), turned into the dashboard's {@link ManagementError}: in terms
 * a page can act on, and never repeating a server error's body to the operator. `conflict` says what a 409 of this
 * operation means, as its contract documents it.
 */
export function managementError(error: CoreManagementError, conflict: ConflictMeaning = "conflict"): ManagementError {
  const status = error.status;
  const detail = error.detail ?? (error.title || `The Management API answered ${String(status)}.`);

  switch (status) {
    case 401: {
      if (challengeError(error.challenge) === "insufficient_user_authentication") {
        return new ManagementError(
          "step_up_required",
          "The Management API asks for a second factor. Sign in again to give one.",
          [],
          null,
          challengeParameter(error.challenge, "acr_values"),
        );
      }

      return new ManagementError("unauthenticated", "Your session at Clavia has ended. Sign in again.");
    }
    case 403: {
      const scope = scopeOf(error.challenge);

      // A refusal no scope would lift (a machine's token writing client grants) is a problem document saying who
      // may; one with a scope is the bearer challenge naming it.
      return new ManagementError(
        "forbidden",
        scope === null && error.detail !== null && error.detail !== undefined
          ? error.detail
          : "Your roles do not allow this.",
        [],
        scope,
      );
    }
    case 404:
      return new ManagementError("not_found", detail);
    case 409:
      return new ManagementError(conflict, detail);
    case 400:
    case 415:
    case 422:
      return new ManagementError("invalid", detail, fieldsOf(error.errors));
    case 429:
      return new ManagementError("rate_limited", "A sending limit is reached. Nothing was done; try again later.");
    case 503:
      return new ManagementError("service_unavailable", "Clavia cannot do this right now. Nothing was done.");
    case null:
      return new ManagementError("unavailable", "The Management API could not be reached.", [], null, null, {
        cause: error,
      });
    default:
      return new ManagementError("unavailable", `The Management API answered ${String(status)}.`);
  }
}

function fieldsOf(errors: unknown): FieldProblem[] {
  if (!Array.isArray(errors)) {
    return [];
  }

  return errors.filter(isRecord).map((error) => ({
    pointer: typeof error.pointer === "string" ? error.pointer : null,
    parameter: typeof error.parameter === "string" ? error.parameter : null,
    detail: typeof error.detail === "string" ? error.detail : "Invalid.",
    ...(typeof error.line === "number" && Number.isInteger(error.line) && error.line > 0 ? { line: error.line } : {}),
  }));
}

/** The scope an `insufficient_scope` challenge names (RFC 6750 §3). */
function scopeOf(challenge: string | null): string | null {
  return challengeParameter(challenge, "scope");
}

/** The `error` a Bearer challenge carries (RFC 6750 §3). */
function challengeError(challenge: string | null): string | null {
  return challengeParameter(challenge, "error");
}

/** One quoted auth-param of a challenge, such as `acr_values` (RFC 9470 §3). */
function challengeParameter(challenge: string | null, name: string): string | null {
  const value = challenge?.match(new RegExp(`(?:^|[\\s,])${name}="([^"]*)"`))?.[1];

  return value === undefined || value === "" ? null : value;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
