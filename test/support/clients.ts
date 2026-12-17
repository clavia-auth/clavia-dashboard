import type { Client } from "@/core/management/schemas";

/** An application as the Management API describes it: a first-party web application signing people in. */
export function client(changes: Partial<Client> = {}): Client {
  return {
    client_id: "acme-reports",
    name: "Acme Reports",
    client_type: "confidential",
    token_endpoint_auth_method: "client_secret_basic",
    redirect_uris: ["https://reports.acme.example/callback"],
    grant_types: ["authorization_code", "refresh_token"],
    response_types: ["code"],
    post_logout_redirect_uris: [],
    is_first_party: true,
    connections: [],
    backchannel_logout_uri: null,
    backchannel_logout_session_required: false,
    require_pkce: true,
    mfa_policy: "optional",
    require_pushed_authorization_requests: false,
    dpop_bound_access_tokens: false,
    accent_color: null,
    initiate_login_uri: null,
    jwks: null,
    request_object_signing_alg: null,
    request_object_encryption_alg: null,
    request_object_encryption_enc: null,
    require_signed_request_object: false,
    jwks_uri: null,
    logo_version: null,
    registration: null,
    created_at: "2026-03-14T09:00:00Z",
    claims: [],
    organization_usage: "deny",
    ...changes,
  };
}
