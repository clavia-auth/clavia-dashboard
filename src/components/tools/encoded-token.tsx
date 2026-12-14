/**
 * The class of each part of a compact token, in the design system's colours: the header, the payload, then the
 * signature (or, for a JWE, the encrypted key, the IV, the ciphertext and the tag).
 */
export const PART_CLASSES = [
  "cl-jwt-header",
  "cl-jwt-payload",
  "cl-jwt-signature",
  "cl-jwt-iv",
  "cl-jwt-signature",
] as const;

export function partClass(index: number): string | undefined {
  return PART_CLASSES[index];
}

/** `text` split into runs, each part of a compact token in its colour and its dots in the text's own. */
export function colourParts(text: string): { text: string; className: string | undefined }[] {
  let part = 0;

  return text.split(/(\.)/).map((run) => {
    if (run === ".") {
      part += 1;
      return { text: run, className: undefined };
    }
    return { text: run, className: partClass(part) };
  });
}

/** A compact token, wrapped anywhere, each part in its colour. */
export function EncodedToken({ token }: { token: string }) {
  return (
    <code className="cl-code cl-token-code">
      {colourParts(token).map((run, index) => (
        <span key={index} className={run.className}>
          {run.text}
        </span>
      ))}
    </code>
  );
}
