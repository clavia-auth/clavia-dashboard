import type { Route } from "next";
import { permanentRedirect } from "next/navigation";

/** The page's old address, from when it was named for the request it builds: Try a sign-in now, its application kept. */
export default async function AuthorizationRequestPage({
  searchParams,
}: {
  searchParams: Promise<{ client?: string }>;
}) {
  const { client } = await searchParams;

  permanentRedirect(
    (typeof client === "string" && client !== ""
      ? `/tools/try-sign-in?${new URLSearchParams({ client }).toString()}`
      : "/tools/try-sign-in") as Route,
  );
}
