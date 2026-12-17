import { ManagementError as CoreManagementError } from "@clavia-auth/core/management";
import { describe, expect, it } from "vitest";

import { managementError } from "@/adapters/management-api/problems";

function response(status: number, headers: Record<string, string> = {}): Response {
  return new Response(null, { status, headers });
}

/** The answer read as `@clavia-auth/core/management` reports a refusal, then turned into the dashboard's. */
function read(answer: Response, body: Record<string, unknown>) {
  const errors = Array.isArray(body.errors) ? (body.errors as { detail: string }[]) : [];
  const text = (key: string) => (typeof body[key] === "string" ? body[key] : undefined);

  return managementError(
    new CoreManagementError({
      status: answer.status,
      title: text("title") ?? text("error") ?? answer.statusText,
      detail: text("detail") ?? text("error_description"),
      errors,
      challenge: answer.headers.get("WWW-Authenticate"),
    }),
  );
}

describe("managementError", () => {
  it("keeps the line a refusal of a text read line by line points at, a stylesheet's", () => {
    const error = read(response(422), {
      title: "Unprocessable Content",
      errors: [
        { pointer: "/css", line: 3, detail: "This at-rule is not allowed." },
        { pointer: "/css", detail: "No line." },
      ],
    });

    expect(error.fields).toEqual([
      { pointer: "/css", parameter: null, detail: "This at-rule is not allowed.", line: 3 },
      { pointer: "/css", parameter: null, detail: "No line." },
    ]);
  });

  // 400: a request the contract refuses; 422: a rule of the server refusing a well-formed one.
  it.each([
    [400, "Bad Request"],
    [422, "Unprocessable Content"],
  ] as const)("reads a %i problem document, field by field", (status, title) => {
    const error = read(response(status), {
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
    const error = read(response(status), { detail: "The request was refused." });

    expect(error.kind).toBe("invalid");
    expect(error.message).toBe("The request was refused.");
    expect(error.fields).toEqual([]);
  });

  it("names the scope an insufficient_scope challenge asks for", () => {
    const error = read(
      response(403, { "WWW-Authenticate": 'Bearer realm="x", error="insufficient_scope", scope="delete:users"' }),
      { error: "insufficient_scope" },
    );

    expect(error.kind).toBe("forbidden");
    expect(error.scope).toBe("delete:users");
  });

  it("turns RFC 9470's challenge into a step-up that names the level to ask for", () => {
    const error = read(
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
    const error = read(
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
    expect(read(response(status), { detail: "x" }).kind).toBe(kind);
  });

  it("says the API could not be reached when no answer came", () => {
    const error = managementError(
      new CoreManagementError({ status: null, title: "The Management API could not be reached" }),
    );

    expect(error.kind).toBe("unavailable");
    expect(error.message).toBe("The Management API could not be reached.");
  });

  it("does not repeat a server error's body to the operator", () => {
    expect(read(response(500), { detail: "SQLSTATE[...] stack trace" }).message).toBe(
      "The Management API answered 500.",
    );
  });
});
