import { tokenClass, tokenizeLines } from "./model-syntax";

/**
 * A model that is read, not edited (a version's), in OpenFGA's language: numbered lines, its tokens coloured as the
 * editor colours them. The line numbers are hidden from assistive technology and from selection, so copying the text
 * copies the model alone.
 */
export function ModelText({ text, labelledBy }: { text: string; labelledBy?: string }) {
  const lines = tokenizeLines(text);

  return (
    <pre className="cl-code-text" role="region" aria-labelledby={labelledBy} tabIndex={0}>
      {lines.map((tokens, index) => (
        <span key={index} className="cl-code-line">
          <span className="cl-code-number" aria-hidden="true">
            {index + 1}
          </span>
          {tokens.map((token, at) => {
            const className = tokenClass(token.kind);

            return className === null ? (
              token.text
            ) : (
              <span key={at} className={className}>
                {token.text}
              </span>
            );
          })}
          {"\n"}
        </span>
      ))}
    </pre>
  );
}
