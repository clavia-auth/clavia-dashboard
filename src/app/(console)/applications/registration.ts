import type { ClientRegistrationAccess } from "@/core/management/schemas";

/** How a client may have registered itself, as the applications list filters by it (`?registration=`). */
export const REGISTRATIONS = [
  { value: "open", label: "Unvetted: registered themselves" },
  { value: "protected", label: "Registered with an access token" },
] as const satisfies readonly { value: ClientRegistrationAccess; label: string }[];

/** The `registration` the URL asks for, or none when it names no such value. */
export function registrationFrom(value: string | undefined): ClientRegistrationAccess | undefined {
  return REGISTRATIONS.find((registration) => registration.value === value)?.value;
}
