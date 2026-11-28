import { describe, expect, it } from "vitest";

import { managementError } from "@/adapters/management-api/problems";

function response(status: number, headers: Record<string, string> = {}): Response {
  return new Response(null, { status, headers });
}

describe("managementError", () => {
  // 400: a request the contract refuses; 422: a rule of the server refusing a well-formed one.
  it.each([
    [400, "Bad Request"],
    [422, "Unprocessable Content"],
  ] as const)("reads a %i problem document, field by field", (status, title) => {
    const error = managementError(response(status), {
      type: "about:blank",
      title,
      status,
      detail: "The request was refused.",
      errors: [
        { pointer: "/email", detail: "Not an email address." },
        { parameter: "page", detail: "Must be at least 1." },
      ],
    });

    expect(error.kind).toBe("invalid");
    expect(error.message).toBe("The request was refused.");
    expect(error.fieldProblem("/email")).toBe("Not an email address.");
    expect(error.fields[1]).toEqual({ pointer: null, parameter: "page", detail: "Must be at least 1." });
  });

  it.each([400, 422] as const)("keeps a %i without errors[] a general error", (status) => {
    const error = managementError(response(status), { detail: "The request was refused." });

    expect(error.kind).toBe("invalid");
    expect(error.message).toBe("The request was refused.");
    expect(error.fields).toEqual([]);
  });

  it("names the scope an insufficient_scope challenge asks for", () => {
    const error = managementError(
      response(403, { "WWW-Authenticate": 'Bearer realm="x", error="insufficient_scope", scope="delete:users"' }),
      { error: "insufficient_scope" },
    );

    expect(error.kind).toBe("forbidden");
    expect(error.scope).toBe("delete:users");
  });

  it("turns RFC 9470's challenge into a step-up that names the level to ask for", () => {
    const error = managementError(
      response(401, {
        "WWW-Authenticate":
          'Bearer realm="https://management.clavia.test/api/v1/", error="insufficient_user_authentication", ' +
          'error_description="A second factor is required.", ' +
          'acr_values="http://schemas.openid.net/pape/policies/2007/06/multi-factor"',
      }),
      { error: "insufficient_user_authentication" },
    );

    expect(error.kind).toBe("step_up_required");
    expect(error.acrValues).toBe("http://schemas.openid.net/pape/policies/2007/06/multi-factor");
  });

  it("keeps a plain invalid token a lost session, even if its description mentions a step-up", () => {
    const error = managementError(
      response(401, {
        "WWW-Authenticate": 'Bearer error="invalid_token", error_description="Not insufficient_user_authentication."',
      }),
      { error: "invalid_token" },
    );

    expect(error.kind).toBe("unauthenticated");
    expect(error.acrValues).toBeNull();
  });

  it.each([
    [401, "unauthenticated"],
    [404, "not_found"],
    [409, "conflict"],
    [400, "invalid"],
    [415, "invalid"],
    [429, "rate_limited"],
    [503, "service_unavailable"],
    [500, "unavailable"],
    [502, "unavailable"],
  ] as const)("turns %i into %s", (status, kind) => {
    expect(managementError(response(status), { detail: "x" }).kind).toBe(kind);
  });

  it("does not repeat a server error's body to the operator", () => {
    expect(managementError(response(500), { detail: "SQLSTATE[...] stack trace" }).message).toBe(
      "The Management API answered 500.",
    );
  });
});
