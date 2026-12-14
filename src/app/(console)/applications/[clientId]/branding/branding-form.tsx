"use client";

import { useActionState, useId, useRef, useState } from "react";

import { ConsequenceButton } from "@/components/app/consequence-button";
import { useActionFeedback } from "@/components/app/use-action-feedback";
import { Button, Card, FilePicker, Notice } from "@/components/clavia";
import { ACCENT_COLOR, accentContrast, CLAVIA_ACCENT, LOGO_TYPES, logoPreview } from "@/core/branding";
import { fieldError, IDLE } from "@/server/action-state";

import { removeLogo, saveLook } from "./actions";
import { SignInLikeness } from "./sign-in-likeness";

/**
 * The application's look on its sign-in pages, its colour and its logo, saved together with the card's button, beside
 * a likeness of the sign-in card wearing them as they are typed. Clavia serves both from its own origin and decides
 * what it takes; this form only spares a round trip.
 */
export function BrandingForm({
  clientId,
  name,
  accentColor,
  logoUrl,
  editable,
}: {
  clientId: string;
  name: string;
  accentColor: string | null;
  logoUrl: string | null;
  editable: boolean;
}) {
  const id = useId();
  const [color, setColor] = useState(accentColor ?? "");
  const [chosen, setChosen] = useState<string | null>(null);
  // Which choice of a file the preview is for: a file read after another was chosen, or after the form was saved or
  // discarded, is dropped.
  const choice = useRef(0);
  const [form, setForm] = useState(0);
  const [state, submit, saving] = useActionState(saveLook.bind(null, clientId), IDLE);
  const forgetChoice = () => {
    choice.current += 1;
    setChosen(null);
  };
  const choose = async (file: File | undefined) => {
    const current = (choice.current += 1);
    const preview = file === undefined ? null : await logoPreview(file);
    if (choice.current === current) setChosen(preview);
  };
  const discard = () => {
    setColor(accentColor ?? "");
    forgetChoice();
    setForm((current) => current + 1);
  };
  useActionFeedback(state, () => {
    forgetChoice();
    setForm((current) => current + 1);
  });
  const typed = color.trim().toLowerCase();
  const valid = typed === "" || ACCENT_COLOR.test(typed);
  const accent = typed !== "" && valid ? typed : (accentColor ?? CLAVIA_ACCENT);
  const contrast = accentContrast(accent);
  const changed = typed !== (accentColor ?? "") || chosen !== null;
  const logo = chosen ?? logoUrl;
  const colourError = valid ? fieldError(state, "accent_color") : "A colour is # and six hexadecimal digits.";

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,24rem)]">
      {editable ? (
        <form action={submit} key={form}>
          <input type="hidden" name="accent_before" value={accentColor ?? ""} />
          <Card
            title="Look"
            description={`The sign-in pages of ${name} show its logo for Clavia's, its name in the heading, and its colour on the buttons and links.`}
            footer={
              <>
                <Button variant="quiet" disabled={!changed || saving} onClick={discard}>
                  Discard
                </Button>
                <Button type="submit" variant="primary" disabled={!changed || !valid || saving} aria-busy={saving}>
                  Save look
                </Button>
              </>
            }
          >
            <fieldset className="cl-options">
              <legend className="cl-field-label">Colour</legend>
              <div className="cl-inline">
                <input
                  type="color"
                  className="cl-color"
                  aria-label="Pick the colour"
                  value={accent}
                  onChange={(event) => setColor(event.target.value)}
                />
                <input
                  className="cl-input cl-input-mono cl-colour-value"
                  name="accent_color"
                  aria-label="Colour, as # and six hexadecimal digits"
                  aria-describedby={`${id}-colour`}
                  aria-invalid={colourError !== undefined || undefined}
                  value={color}
                  onChange={(event) => setColor(event.target.value)}
                  placeholder="Clavia's own"
                  spellCheck={false}
                  autoComplete="off"
                  maxLength={7}
                />
                {typed !== "" ? (
                  <Button size="sm" variant="quiet" onClick={() => setColor("")}>
                    Use Clavia&apos;s colour
                  </Button>
                ) : null}
              </div>
              <span id={`${id}-colour`} className={colourError !== undefined ? "cl-field-error" : "cl-field-help"}>
                {colourError ??
                  (typed === ""
                    ? `Empty: Clavia's own colour, with ${contrast.name.toLowerCase()} text on it (a contrast of ${contrast.ratio}).`
                    : `Clavia puts ${contrast.name.toLowerCase()} text on it, a contrast of ${contrast.ratio}: white or dark, whichever reads better.`)}
              </span>
            </fieldset>
            <fieldset className="cl-options">
              <legend className="cl-field-label">Logo</legend>
              <div className="cl-inline">
                <span className="cl-logo">
                  {logo !== null ? (
                    // eslint-disable-next-line @next/next/no-img-element -- an image of this server's, any shape
                    <img src={logo} alt={chosen !== null ? "The logo chosen, not saved yet" : `${name}'s logo`} />
                  ) : (
                    "Clavia's logo"
                  )}
                </span>
                <FilePicker
                  className="cl-grow"
                  label={logoUrl === null ? "Choose a logo…" : "Choose another logo…"}
                  name="logo"
                  aria-describedby={`${id}-logo`}
                  aria-invalid={fieldError(state, "logo") !== undefined}
                  accept={LOGO_TYPES.join(",")}
                  onChange={(event) => void choose(event.target.files?.[0])}
                />
                {logoUrl !== null && chosen === null ? (
                  <ConsequenceButton
                    label="Remove the logo…"
                    variant="quiet"
                    title={`Remove ${name}'s logo?`}
                    confirmLabel="Remove the logo"
                    action={removeLogo.bind(null, clientId)}
                  >
                    {`The sign-in pages of ${name} show Clavia's logo again. Upload one to undo.`}
                  </ConsequenceButton>
                ) : null}
              </div>
              <span
                id={`${id}-logo`}
                className={fieldError(state, "logo") !== undefined ? "cl-field-error" : "cl-field-help"}
              >
                {fieldError(state, "logo") ??
                  "Shown for Clavia's at the top of the sign-in card: a PNG, JPEG or WebP image, 16 to 1024 pixels a side, at most 256 KiB. Never SVG, which can carry script."}
              </span>
            </fieldset>
          </Card>
        </form>
      ) : (
        <Card title="Look" description={`What the sign-in pages of ${name} wear.`}>
          <Notice title="Read only">
            Your roles do not grant <code className="cl-word">update:clients</code>, which changing the look needs.
          </Notice>
          <dl className="cl-facts">
            <dt>Colour</dt>
            <dd>
              {accentColor === null ? (
                <span className="cl-muted">Clavia&apos;s own</span>
              ) : (
                <span className="cl-mono">{accentColor}</span>
              )}
              <span className="cl-sub">{`Text on it: ${contrast.name.toLowerCase()}, ${contrast.ratio}`}</span>
            </dd>
            <dt>Logo</dt>
            <dd>
              <span className="cl-logo">
                {logoUrl !== null ? (
                  // eslint-disable-next-line @next/next/no-img-element -- an image of this server's, any shape
                  <img src={logoUrl} alt={`${name}'s logo`} />
                ) : (
                  "Clavia's logo"
                )}
              </span>
            </dd>
          </dl>
        </Card>
      )}
      <Card
        title="On the sign-in page"
        description={changed ? "As it will look once saved." : "As a person sees it on its sign-in page."}
      >
        <SignInLikeness name={name} accent={accent} logo={logo} />
      </Card>
    </div>
  );
}
