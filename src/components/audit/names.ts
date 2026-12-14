/** What the audit trail's ids stand for, as far as the operator may read them: read by `auditNames()` on the server. */
export type AuditNames = Readonly<{
  users: Readonly<Record<string, string>>;
  clients: Readonly<Record<string, string>>;
  roles: Readonly<Record<string, string>>;
  resourceServers: Readonly<Record<string, string>>;
  webhooks: Readonly<Record<string, string>>;
}>;

/** No names known: every id is shown as an id. */
export const NO_NAMES: AuditNames = { users: {}, clients: {}, roles: {}, resourceServers: {}, webhooks: {} };
