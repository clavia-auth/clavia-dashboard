import { cn } from "cn";

/**
 * The colour of each part of a compact token: the header, the payload, then the signature (or, for a JWE, the
 * encrypted key, the IV, the ciphertext and the tag). The decoded cards wear the same colours.
 */
export const PART_COLOURS = [
  "text-gold-foreground",
  "text-primary",
  "text-muted-foreground",
  "text-accent-foreground",
  "text-muted-foreground",
] as const;

export function partColour(index: number): string {
  return PART_COLOURS[index] ?? "text-foreground";
}

/** `text` split into runs, each part of a compact token in its colour and its dots in the text's own. */
export function colourParts(text: string): { text: string; className: string | undefined }[] {
  let part = 0;

  return text.split(/(\.)/).map((run) => {
    if (run === ".") {
      part += 1;
      return { text: run, className: "text-foreground" };
    }
    return { text: run, className: partColour(part) };
  });
}

/** A compact token, wrapped anywhere, each part in its colour. */
export function EncodedToken({ token, className }: { token: string; className?: string }) {
  return (
    <code className={cn("block font-mono text-sm leading-relaxed break-all whitespace-pre-wrap", className)}>
      {colourParts(token).map((run, index) => (
        <span key={index} className={run.className}>
          {run.text}
        </span>
      ))}
    </code>
  );
}
