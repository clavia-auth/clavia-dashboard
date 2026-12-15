/**
 * When an event happened, as the audit log's first column says it: the time to the second on the day it is read,
 * the day and the minute within the year, the date before; with no `now` (the server, which does not know the reader's day), the day and the minute.
 * `timeZone` is the reader's (the browser's), or UTC where
 * the page is drawn before the browser has it.
 */
export function clockTime(at: Date, now: Date | null, timeZone?: string): string {
  const day = (date: Date) =>
    new Intl.DateTimeFormat("en-CA", { year: "numeric", month: "2-digit", day: "2-digit", timeZone }).format(date);
  if (now !== null && day(at) === day(now)) {
    return new Intl.DateTimeFormat("en-GB", {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: false,
      timeZone,
    }).format(at);
  }
  const year = (date: Date) => new Intl.DateTimeFormat("en", { year: "numeric", timeZone }).format(date);
  if (now === null || year(at) === year(now)) {
    return new Intl.DateTimeFormat("en-GB", {
      day: "numeric",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
      timeZone,
    }).format(at);
  }

  return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone }).format(at);
}

/** The whole instant, for a dialog or a tooltip: "14 December 2026 at 09:12:30 UTC" in UTC, else the reader's zone. */
export function fullTime(at: Date, timeZone?: string): string {
  return new Intl.DateTimeFormat("en-GB", {
    dateStyle: "long",
    timeStyle: "long",
    hour12: false,
    timeZone,
  }).format(at);
}
