/**
 * A look on the sign-in pages: an application's (Clavia #25), a tenant's and an organization's (Clavia 0.20). The rules
 * the dashboard shares with Clavia, so what it previews is what the pages will show.
 */

/** `#` and six hexadecimal digits: the only accent colour Clavia takes. */
export const ACCENT_COLOR = /^#[0-9a-f]{6}$/i;

/** The images Clavia takes as a logo, recognised by their content; never SVG, which can carry script. */
export const LOGO_TYPES = ["image/png", "image/jpeg", "image/webp"] as const;

/** At most 256 KiB, as Clavia allows. */
export const LOGO_MAX_BYTES = 256 * 1024;

/**
 * A chosen logo as a `data:` URL, for the preview before it is saved: whatever the file, since Clavia decides what it
 * takes when it is saved, and an image element runs no script. A `data:` URL rather than `URL.createObjectURL()`: the
 * console's Content-Security-Policy allows `data:` images and not `blob:` ones, and there is no object URL to revoke.
 */
export async function logoPreview(file: Blob): Promise<string> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  let binary = "";
  for (let start = 0; start < bytes.length; start += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(start, start + 0x8000));
  }

  return `data:${file.type};base64,${btoa(binary)}`;
}

const DARK_TEXT = "#12211a";
const LIGHT_TEXT = "#ffffff";

/**
 * The text Clavia draws on an accent colour: white or its dark ink, whichever contrasts more (WCAG 2.2,
 * relative luminance and contrast ratio), as `AccentColor::textColor()` decides it.
 */
export function accentTextColor(hex: string): string {
  const luminance = relativeLuminance(hex);
  const onWhite = 1.05 / (luminance + 0.05);
  const onDark = (luminance + 0.05) / (relativeLuminance(DARK_TEXT) + 0.05);

  return onWhite >= onDark ? LIGHT_TEXT : DARK_TEXT;
}

/** The contrast ratio of two colours (WCAG 2.2): 1 for the same colour, 21 for black on white. */
export function contrastRatio(one: string, other: string): number {
  const [light, dark] = [relativeLuminance(one), relativeLuminance(other)].sort((a, b) => b - a) as [number, number];

  return (light + 0.05) / (dark + 0.05);
}

/** What the text on an accent is called, and how well it reads there: "White, 7.4:1". */
export function accentContrast(hex: string): { text: string; name: "White" | "Dark"; ratio: string } {
  const text = accentTextColor(hex);

  return {
    text,
    name: text === LIGHT_TEXT ? "White" : "Dark",
    ratio: `${(Math.floor(contrastRatio(hex, text) * 10) / 10).toFixed(1)}:1`,
  };
}

/**
 * The colour field over a newer copy of the application's colour, after Clavia refused a save because the application
 * changed meanwhile (issue 256): what the operator typed when they changed it (case and spaces aside), else the
 * colour it has now. Each is the field's text: empty for Clavia's own.
 */
export function keptColour(base: string, mine: string, theirs: string): string {
  const read = (colour: string) => colour.trim().toLowerCase();

  return read(mine) === read(base) ? theirs : mine;
}

/** A colour scheme of the sign-in pages: a tenant sets a page background for each. */
export type ColorScheme = "light" | "dark";

/** The pages' text in each scheme (`ColorScheme::ink()`), which a page background must keep readable. */
export const PAGE_INK: Readonly<Record<ColorScheme, string>> = { light: "#0f1a15", dark: "#e8efeb" };

/** The pages' own background behind the card in each scheme, where a tenant sets none (auth.css, `--ground`). */
export const CLAVIA_GROUND: Readonly<Record<ColorScheme, string>> = { light: "#f4f6f4", dark: "#0d1411" };

/** WCAG's contrast for text, which Clavia holds a page background to against the pages' text (`Contrast::TEXT`). */
export const TEXT_CONTRAST = 4.5;

/**
 * How the pages' text reads on a page background in its scheme, as Clavia judges it (`PageBackground`): the ratio, in
 * words, and whether it keeps 4.5:1, below which Clavia refuses the background.
 */
export function backgroundContrast(hex: string, scheme: ColorScheme): { ratio: string; readable: boolean } {
  const ratio = contrastRatio(hex, PAGE_INK[scheme]);

  return { ratio: `${(Math.floor(ratio * 10) / 10).toFixed(1)}:1`, readable: ratio >= TEXT_CONTRAST };
}

/** Clavia's own accent on its sign-in pages, which an application without a colour keeps. */
export const CLAVIA_ACCENT = "#2d6a4f";

function relativeLuminance(hex: string): number {
  const channel = (offset: number) => {
    const value = parseInt(hex.slice(offset, offset + 2), 16) / 255;

    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  };

  return 0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5);
}
