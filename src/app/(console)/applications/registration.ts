import type { ClientRegistrationAccess } from "@/core/management/schemas";

/**
 * Where an application came from, as the list filters by it (`?registration=`): Clavia filters by how an application
 * registered itself, and by nothing else, so an application made by an operator is only ever among "every origin".
 */
export const REGISTRATIONS = [
  { value: "protected", label: "Registered itself, with an access token" },
  { value: "open", label: "Unvetted" },
] as const satisfies readonly { value: ClientRegistrationAccess; label: string }[];

/** The `registration` the URL asks for, or none when it names no such value. */
export function registrationFrom(value: string | undefined): ClientRegistrationAccess | undefined {
  return REGISTRATIONS.find((registration) => registration.value === value)?.value;
}
