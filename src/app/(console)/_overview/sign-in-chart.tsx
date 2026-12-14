import type { DayCounts } from "@/components/audit/activity";

const WEEKDAY = new Intl.DateTimeFormat("en", { weekday: "short", timeZone: "UTC" });
const DATE = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });

/** The height of the tallest day's column, in pixels, and the least a day with any refusal shows of it. */
const HEIGHT = 168;
const LEAST = 3;

/**
 * Sign-ins by day, each day's refusals stacked on its sign-ins, in the design system's chart colours: no chart library,
 * so nothing to ship and nothing to theme twice. The figures are in a table for screen readers, and in each column's
 * title, since a bar's height alone should not carry them. Days are UTC, as the audit trail counts them.
 */
export function SignInChart({ days }: { days: readonly DayCounts[] }) {
  const peak = Math.max(1, ...days.map((day) => day.signedIn + day.refused));
  const signedIn = days.reduce((sum, day) => sum + day.signedIn, 0);
  const refused = days.reduce((sum, day) => sum + day.refused, 0);
  const height = (count: number) => (count === 0 ? 0 : Math.max(LEAST, Math.round((count / peak) * HEIGHT)));

  return (
    <div className="cl-chart">
      <div className="cl-chart-legend">
        <span>
          <span className="cl-chart-swatch cl-chart-ok" aria-hidden="true" />
          Signed in · {signedIn.toLocaleString("en")}
        </span>
        <span>
          <span className="cl-chart-swatch cl-chart-refused" aria-hidden="true" />
          Refused · {refused.toLocaleString("en")}
        </span>
        <span className="cl-muted">Days are UTC.</span>
      </div>
      <div className="cl-chart-bars" aria-hidden="true">
        {days.map((day) => (
          <div
            key={day.day.toISOString()}
            className="cl-chart-day"
            title={`${DATE.format(day.day)}: ${day.signedIn} signed in, ${day.refused} refused`}
          >
            <div className="cl-chart-refused" style={{ height: height(day.refused) }} />
            <div className="cl-chart-ok" style={{ height: height(day.signedIn) }} />
          </div>
        ))}
      </div>
      <div className="cl-chart-labels" aria-hidden="true">
        {days.map((day, index) => (
          <span key={day.day.toISOString()}>{index === days.length - 1 ? "Today" : WEEKDAY.format(day.day)}</span>
        ))}
      </div>
      <table className="cl-sr-only">
        <caption>Sign-ins and refused sign-ins by day</caption>
        <thead>
          <tr>
            <th scope="col">Day</th>
            <th scope="col">Signed in</th>
            <th scope="col">Refused</th>
          </tr>
        </thead>
        <tbody>
          {days.map((day) => (
            <tr key={day.day.toISOString()}>
              <th scope="row">{DATE.format(day.day)}</th>
              <td>{day.signedIn}</td>
              <td>{day.refused}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
