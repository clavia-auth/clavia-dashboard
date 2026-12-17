import { accentTextColor } from "@/core/branding";

/**
 * A likeness of Clavia's sign-in card wearing a look, drawn with the design system's tokens: a logo for Clavia's, a
 * name above the heading (a tenant's or an organization's, never in the heading itself), the heading (an application's
 * "Sign in to Acme Reports"), the colour on the primary button and the links with the text Clavia chooses on it, and the
 * page behind the card. In one colour scheme, the dashboard's unless `scheme` names one. A picture, not the page: Clavia
 * draws the real one.
 */
export function SignInLikeness({
  title,
  brand = null,
  accent,
  logo,
  ground = null,
  scheme,
}: {
  title: string;
  brand?: string | null;
  accent: string;
  logo: string | null;
  /** The page's background behind the card; the scheme's own without one. */
  ground?: string | null;
  scheme?: "light" | "dark";
}) {
  const text = accentTextColor(accent);
  const label = `The sign-in card${brand === null ? "" : ` of ${brand}`}${scheme === undefined ? "" : `, ${scheme}`}, its buttons in ${accent}`;

  return (
    <div
      className="cl-likeness"
      role="img"
      aria-label={label}
      data-theme={scheme}
      style={ground === null ? undefined : { background: ground }}
    >
      <div className="cl-likeness-card" aria-hidden="true">
        <span className="cl-likeness-logo">
          {logo !== null ? (
            // eslint-disable-next-line @next/next/no-img-element -- the logo as the pages show it, any shape
            <img src={logo} alt="" />
          ) : (
            <span className="cl-likeness-mark" />
          )}
        </span>
        {brand !== null ? <span className="cl-likeness-brand">{brand}</span> : null}
        <p className="cl-likeness-title">{title}</p>
        <span className="cl-likeness-label">Email</span>
        <span className="cl-likeness-input" />
        <span className="cl-likeness-label">Password</span>
        <span className="cl-likeness-input" />
        <span className="cl-likeness-button" style={{ background: accent, color: text }}>
          Sign in
        </span>
        <span className="cl-likeness-link" style={{ color: accent }}>
          Forgot it?
        </span>
        <span className="cl-likeness-or">or</span>
        <span className="cl-likeness-button cl-likeness-secondary">Sign in with a passkey</span>
      </div>
    </div>
  );
}
