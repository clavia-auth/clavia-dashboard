"use client";

import { startTransition, useActionState, useId, useRef, useState } from "react";

import { ConsequenceButton } from "@/components/app/consequence-button";
import { SignInLikeness } from "@/components/app/sign-in-likeness";
import { useActionFeedback } from "@/components/app/use-action-feedback";
import { useStartOver } from "@/components/app/use-start-over";
import { Button, Card, Field, FilePicker, Notice } from "@/components/clavia";
import {
  ACCENT_COLOR,
  accentContrast,
  backgroundContrast,
  CLAVIA_GROUND,
  type ColorScheme,
  LOGO_TYPES,
  logoPreview,
} from "@/core/branding";
import { type ActionState, fieldError, IDLE } from "@/server/action-state";

/** A look as Clavia gives it: a tenant's, or an organization's (whose name is not one of its values). */
export type Look = Readonly<{
  display_name?: string | null;
  accent_color: string | null;
  page_background: Readonly<{ light: string | null; dark: string | null }>;
}>;

/**
 * What a value left empty falls back to: the level below's look (Clavia's under a tenant, the tenant's under an
 * organization), its name in a sentence ("Clavia's", "the tenant's"), and its logo.
 */
export type LookFallback = Readonly<{
  from: string;
  accent: string;
  light: string | null;
  dark: string | null;
  logoUrl: string | null;
}>;

/** The look as the form edits it: every colour as its field's text, empty for the level below's. */
type Draft = Readonly<{ display_name: string; accent_color: string; light: string; dark: string }>;

const draftOf = (look: Look): Draft => ({
  display_name: look.display_name ?? "",
  accent_color: look.accent_color ?? "",
  light: look.page_background.light ?? "",
  dark: look.page_background.dark ?? "",
});

const read = (text: string) => text.trim().toLowerCase();
const validColour = (text: string) => read(text) === "" || ACCENT_COLOR.test(read(text));

/**
 * A look on the sign-in pages, saved with the card's button: what changed is sent, each value emptied falls back to the
 * level below's, and a logo chosen is uploaded with it. Beside it, the sign-in card in each colour scheme as it will
 * look; a page background the pages' text would not read on (under 4.5:1, which Clavia refuses) is said at its field as
 * it is typed. A tenant's has a display name; an organization's name is its display name (`brand`), never a field.
 */
export function LookForm({
  look,
  named,
  brand = null,
  description,
  fallback,
  logoUrl,
  editable,
  save,
  removeLogo,
}: {
  look: Look;
  /** Whether the display name is one of its values (a tenant's), shown above the heading. */
  named: boolean;
  /** The name shown above the heading when it is not a value here (an organization's display name). */
  brand?: string | null;
  description: string;
  fallback: LookFallback;
  logoUrl: string | null;
  editable: boolean;
  /** A server action bound to whose look it is, reading the form's fields. */
  save: (state: ActionState, form: FormData) => Promise<ActionState>;
  removeLogo: () => Promise<ActionState>;
}) {
  const id = useId();
  const [draft, setDraft] = useState<Draft>(() => draftOf(look));
  const saved = JSON.stringify(draftOf(look));
  useStartOver(saved, () => setDraft(draftOf(look)));
  const [chosen, setChosen] = useState<string | null>(null);
  // Which choice of a file the preview is for: one read after another was chosen, or after a save, is dropped.
  const choice = useRef(0);
  const [form, setForm] = useState(0);
  const [state, submit, saving] = useActionState(save, IDLE);
  const forgetChoice = () => {
    choice.current += 1;
    setChosen(null);
  };
  useActionFeedback(state, () => {
    forgetChoice();
    setForm((current) => current + 1);
  });
  const choose = async (file: File | undefined) => {
    const current = (choice.current += 1);
    const preview = file === undefined ? null : await logoPreview(file);
    if (choice.current === current) setChosen(preview);
  };
  const set = (field: keyof Draft, value: string) => setDraft((before) => ({ ...before, [field]: value }));
  const discard = () => {
    setDraft(draftOf(look));
    forgetChoice();
    setForm((current) => current + 1);
  };

  const accent = validColour(draft.accent_color) && read(draft.accent_color) !== "" ? read(draft.accent_color) : null;
  const ground = (scheme: ColorScheme) => {
    const typed = read(draft[scheme]);
    return typed !== "" && ACCENT_COLOR.test(typed) ? typed : fallback[scheme];
  };
  const before = draftOf(look);
  const changed =
    chosen !== null ||
    (Object.keys(before) as (keyof Draft)[]).some((field) => read(before[field]) !== read(draft[field]));
  const valid = validColour(draft.accent_color) && validColour(draft.light) && validColour(draft.dark);
  const logo = chosen ?? logoUrl ?? fallback.logoUrl;
  const shownBrand = named ? (draft.display_name.trim() === "" ? null : draft.display_name.trim()) : brand;

  return (
    <div className="cl-beside">
      <form
        key={form}
        onSubmit={(event) => {
          // Dispatched by hand rather than as the form's action, which React follows with a reset of the form: a logo
          // chosen would be dropped when the save is refused, and its preview would no longer be what is sent.
          event.preventDefault();
          const data = new FormData(event.currentTarget);
          startTransition(() => submit(data));
        }}
      >
        {named ? <input type="hidden" name="before_display_name" value={before.display_name} /> : null}
        <input type="hidden" name="before_accent_color" value={before.accent_color} />
        <input type="hidden" name="before_page_background.light" value={before.light} />
        <input type="hidden" name="before_page_background.dark" value={before.dark} />
        <Card
          title="Look"
          description={description}
          footer={
            editable ? (
              <>
                <Button variant="quiet" disabled={!changed || saving} onClick={discard}>
                  Discard
                </Button>
                <Button type="submit" variant="primary" disabled={!changed || !valid || saving} aria-busy={saving}>
                  Save look
                </Button>
              </>
            ) : undefined
          }
        >
          {!editable ? (
            <Notice title="Read only">
              Your roles do not grant <code className="cl-word">update:branding</code>, which changing the look needs.
            </Notice>
          ) : null}
          <fieldset className="cl-form cl-fieldset" disabled={!editable || saving}>
            {named ? (
              <Field
                label="Display name"
                optional
                help="Shown above the pages' heading, never in it. Empty for none."
                error={fieldError(state, "display_name")}
              >
                <input
                  className="cl-input"
                  name="display_name"
                  maxLength={255}
                  autoComplete="off"
                  value={draft.display_name}
                  onChange={(event) => set("display_name", event.target.value)}
                />
              </Field>
            ) : null}
            <ColourField
              name="accent_color"
              label="Colour"
              value={draft.accent_color}
              fallback={fallback.accent}
              from={fallback.from}
              onChange={(value) => set("accent_color", value)}
              help={(hex) => {
                const contrast = accentContrast(hex);
                return `On the buttons and links. Clavia puts ${contrast.name.toLowerCase()} text on it, a contrast of ${contrast.ratio}.`;
              }}
              error={fieldError(state, "accent_color")}
            />
            {(["light", "dark"] as const).map((scheme) => (
              <ColourField
                key={scheme}
                name={`page_background.${scheme}`}
                label={scheme === "light" ? "Page background, light" : "Page background, dark"}
                value={draft[scheme]}
                fallback={fallback[scheme] ?? CLAVIA_GROUND[scheme]}
                from={fallback.from}
                onChange={(value) => set(scheme, value)}
                help={(hex) => {
                  const contrast = backgroundContrast(hex, scheme);
                  return contrast.readable
                    ? `Behind the card in the ${scheme} scheme. The pages' text reads at ${contrast.ratio} on it.`
                    : `The pages' text would read at only ${contrast.ratio} on it: Clavia refuses under 4.5:1.`;
                }}
                warn={(hex) => !backgroundContrast(hex, scheme).readable}
                error={fieldError(state, `page_background/${scheme}`) ?? fieldError(state, "page_background")}
              />
            ))}
            <fieldset className="cl-options">
              <legend className="cl-field-label">Logo</legend>
              <div className="cl-inline">
                <span className="cl-logo">
                  {logo !== null ? (
                    // eslint-disable-next-line @next/next/no-img-element -- an image of this server's, any shape
                    <img
                      src={logo}
                      alt={
                        chosen !== null
                          ? "The logo chosen, not saved yet"
                          : logoUrl !== null
                            ? "The logo"
                            : `${fallback.from} logo`
                      }
                    />
                  ) : (
                    "Clavia's logo"
                  )}
                </span>
                {editable ? (
                  <FilePicker
                    className="cl-grow"
                    label={logoUrl === null ? "Choose a logo…" : "Choose another logo…"}
                    name="logo"
                    aria-describedby={`${id}-logo`}
                    aria-invalid={fieldError(state, "logo") !== undefined}
                    accept={LOGO_TYPES.join(",")}
                    onChange={(event) => void choose(event.target.files?.[0])}
                  />
                ) : null}
                {editable && logoUrl !== null && chosen === null ? (
                  <ConsequenceButton
                    label="Remove the logo…"
                    variant="quiet"
                    title="Remove the logo?"
                    confirmLabel="Remove the logo"
                    action={removeLogo}
                  >
                    {`The pages show ${fallback.from} logo again, or an application's where it has one. Upload one to undo.`}
                  </ConsequenceButton>
                ) : null}
              </div>
              <span
                id={`${id}-logo`}
                className={fieldError(state, "logo") !== undefined ? "cl-field-error" : "cl-field-help"}
              >
                {fieldError(state, "logo") ??
                  "A PNG, JPEG or WebP image, 16 to 1024 pixels a side, at most 256 KiB. Never SVG, which can carry script."}
              </span>
            </fieldset>
          </fieldset>
        </Card>
      </form>
      <Card
        title="On the sign-in page"
        description={changed ? "As it will look once saved, in each colour scheme." : "In each colour scheme."}
      >
        <div className="cl-stack">
          {(["light", "dark"] as const).map((scheme) => (
            <SignInLikeness
              key={scheme}
              title="Sign in"
              brand={shownBrand}
              accent={accent ?? fallback.accent}
              logo={logo}
              ground={ground(scheme)}
              scheme={scheme}
            />
          ))}
        </div>
      </Card>
    </div>
  );
}

/** A colour: picked or typed as `#` and six digits, empty for the level below's, with what it means said under it. */
function ColourField({
  name,
  label,
  value,
  fallback,
  from,
  onChange,
  help,
  warn = () => false,
  error,
}: {
  name: string;
  label: string;
  value: string;
  fallback: string;
  /** What empty falls back to, in a sentence: "Clavia's", "the tenant's". */
  from: string;
  onChange: (value: string) => void;
  help: (hex: string) => string;
  warn?: (hex: string) => boolean;
  error: string | undefined;
}) {
  const id = useId();
  const typed = read(value);
  const valid = validColour(value);
  const hex = typed !== "" && valid ? typed : fallback;
  const message = !valid ? "A colour is # and six hexadecimal digits." : error;
  const said = message ?? (typed === "" ? `Empty: ${from} own. ${help(fallback)}` : help(hex));
  const bad = message !== undefined || (typed !== "" && warn(hex));

  return (
    <fieldset className="cl-options">
      <legend className="cl-field-label">{label}</legend>
      <div className="cl-inline">
        <input
          type="color"
          className="cl-color"
          aria-label={`Pick the ${label.toLowerCase()}`}
          value={hex}
          onChange={(event) => onChange(event.target.value)}
        />
        <input
          className="cl-input cl-input-mono cl-colour-value"
          name={name}
          aria-label={`${label}, as # and six hexadecimal digits`}
          aria-describedby={`${id}-help`}
          aria-invalid={bad || undefined}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          placeholder={`${capitalised(from)} own`}
          spellCheck={false}
          autoComplete="off"
          maxLength={7}
        />
        {typed !== "" ? (
          <Button size="sm" variant="quiet" onClick={() => onChange("")}>
            {`Use ${from}`}
          </Button>
        ) : null}
      </div>
      <span id={`${id}-help`} className={bad ? "cl-field-error" : "cl-field-help"}>
        {said}
      </span>
    </fieldset>
  );
}

const capitalised = (words: string) => words.charAt(0).toUpperCase() + words.slice(1);
