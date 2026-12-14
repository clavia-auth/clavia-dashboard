import { accentTextColor } from "@/core/branding";

/**
 * A likeness of Clavia's sign-in card wearing an application's look, drawn with the design system's tokens: its
 * logo for Clavia's, its name in the heading ("Sign in to Acme Reports"), its colour on the primary button and the
 * links, with the text Clavia chooses on it. A picture, not the page: Clavia draws the real one.
 */
export function SignInLikeness({ name, accent, logo }: { name: string; accent: string; logo: string | null }) {
  const text = accentTextColor(accent);

  return (
    <div className="cl-likeness" role="img" aria-label={`The sign-in card of ${name}, its buttons in ${accent}`}>
      <div className="cl-likeness-card" aria-hidden="true">
        <span className="cl-likeness-logo">
          {logo !== null ? (
            // eslint-disable-next-line @next/next/no-img-element -- the logo as the pages show it, any shape
            <img src={logo} alt="" />
          ) : (
            <span className="cl-likeness-mark" />
          )}
        </span>
        <p className="cl-likeness-title">{`Sign in to ${name}`}</p>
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
