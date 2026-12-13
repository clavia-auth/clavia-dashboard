/**
 * What the top bar calls the deployment when `DASHBOARD_ENVIRONMENT` does not say: **Development** when the issuer is
 * on a name reserved for testing and documentation (RFC 6761 §6.2 `.test`, §6.3 `.localhost` and `localhost`,
 * §6.4 `.invalid`; RFC 2606 `.example`), which no live deployment can use; **Production** otherwise. An unnamed
 * deployment is taken for the live one: the cautious reading, for a console that changes who can sign in.
 */
export function environmentName(setting: string | null | undefined, issuerHost: string): string {
  if (setting !== null && setting !== undefined && setting.trim() !== "") return setting.trim();
  const host = issuerHost.toLowerCase().replace(/\.$/, "").replace(/:\d+$/, "");
  const reserved = ["test", "localhost", "invalid", "example"];
  const label = host.split(".").pop() ?? "";

  return host === "localhost" || reserved.includes(label) ? "Development" : "Production";
}
