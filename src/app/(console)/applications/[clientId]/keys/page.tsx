import type { Route } from "next";
import { permanentRedirect } from "next/navigation";

/** The tab's old address: the Keys tab is Signed requests now, apart from the server's own signing keys. */
export default async function ApplicationKeysPage({ params }: { params: Promise<{ clientId: string }> }) {
  const { clientId } = await params;

  permanentRedirect(`/applications/${encodeURIComponent(clientId)}/signed-requests` as Route);
}
