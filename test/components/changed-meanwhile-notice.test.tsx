import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { ChangedMeanwhileNotice } from "@/components/app/changed-meanwhile-notice";
import { changedMeanwhile } from "@/core/changed-meanwhile";
import { IDLE } from "@/server/action-state";

const html = (element: React.ReactElement) => renderToStaticMarkup(element).replaceAll("&#x27;", "'");

describe("the notice above a form whose change was refused because its record changed meanwhile", () => {
  it("says so in words: the record shown is current, the operator's changes are kept to review and save again", () => {
    const message = changedMeanwhile("sign-in method");
    const markup = html(
      <ChangedMeanwhileNotice state={{ status: "error", message, fields: {}, at: 1, reloaded: true }} />,
    );

    expect(markup).toContain('<span class="cl-notice-title">Changed while you were editing</span>');
    expect(markup).toContain(message);
    expect(message).toContain("by another operator");
    expect(message).toContain("What is shown now is the sign-in method as it is, with your changes kept");
    expect(message).toContain("review them and save again");
  });

  it("says nothing for any other outcome", () => {
    expect(html(<ChangedMeanwhileNotice state={IDLE} />)).toBe("");
    expect(html(<ChangedMeanwhileNotice state={{ status: "error", message: "Taken.", fields: {}, at: 1 }} />)).toBe("");
  });
});
