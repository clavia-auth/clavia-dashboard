import type { Metadata } from "next";

import { isManagementError } from "@/core/management/errors";
import type { CustomCss } from "@/core/management/schemas";
import { signedIn } from "@/server/operator";

import { StylesheetEditor } from "./stylesheet-editor";

export const metadata: Metadata = { title: "Stylesheet" };

/** The tenant's own stylesheet, as Clavia keeps it: none until one is saved (Clavia's `404`). */
export default async function StylesheetPage() {
  const { operator, api } = await signedIn();
  let kept: CustomCss | null = null;
  try {
    kept = await api.branding.css();
  } catch (error) {
    if (!isManagementError(error, "not_found")) throw error;
  }

  return (
    <StylesheetEditor
      css={kept?.css ?? null}
      version={kept?.version ?? ""}
      editable={operator.can("update:branding")}
    />
  );
}
