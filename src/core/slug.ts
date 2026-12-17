/** Letters that decompose into no plain letter, written as their usual Latin spelling. */
const SPELLED: Readonly<Record<string, string>> = {
  ß: "ss",
  æ: "ae",
  œ: "oe",
  ø: "o",
  đ: "d",
  ð: "d",
  ł: "l",
  þ: "th",
  ı: "i",
};

/**
 * An identifier made from what something is called, for a field that then lets the operator change it (a tenant's
 * slug, an organization's name): accents dropped, lower case, every run of anything but a to z and 0 to 9 one hyphen,
 * none at either end, cut to `maxLength` without leaving a hyphen at the end. Empty when nothing is left.
 */
export function slugify(text: string, maxLength: number): string {
  return text
    .toLowerCase()
    .replace(/[ßæœøđðłþı]/g, (letter) => SPELLED[letter] ?? letter)
    .normalize("NFKD")
    .replace(/\p{M}+/gu, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, maxLength)
    .replace(/-+$/, "");
}
