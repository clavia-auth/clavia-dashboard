import { verbatimParts } from "./rules";

/**
 * A value someone may copy by hand, character for character (a secret, an ID), inside a box that breaks it at any
 * character (`word-break: break-all`): each hyphen is kept with the character after it, so a line never ends on one.
 * A browser otherwise prefers to break after a hyphen, and even breaking at any character can land on one; a hyphen
 * at the end of a line reads as hyphenation, and gets left out or added. A value with a hyphen is one span, so a flex
 * box lays it out as one item; one without is its text. Selecting it copies the value as it is.
 */
export function Verbatim({ value }: { value: string }) {
  const parts = verbatimParts(value);
  if (parts.length <= 1) return value;

  return (
    <span className="cl-verbatim">
      {parts.map((part, index) =>
        part.startsWith("-") ? (
          <span key={index} className="cl-verbatim-keep">
            {part}
          </span>
        ) : (
          part
        ),
      )}
    </span>
  );
}
