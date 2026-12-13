import type { User } from "@/core/management/schemas";

/**
 * What a user's tabs call the person in their sentences ("What Grace may do"): their given name, else their full
 * name, else their address. Never empty: the address always is something.
 */
export function callName(user: Pick<User, "given_name" | "name" | "email">): string {
  const given = user.given_name?.trim();
  if (given) return given;
  const name = user.name?.trim();

  return name ? name : user.email;
}

const DAY = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

/** A day, as the user's page writes one ("14 March 2026"), in UTC so the server and the browser agree. */
export function day(instant: string): string {
  return DAY.format(new Date(instant));
}
