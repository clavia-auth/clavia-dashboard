import { NextResponse } from "next/server";

import { isManagementError } from "@/core/management/errors";
import { signedIn } from "@/server/operator";

/**
 * The tenant's logo, for the Branding page's preview: read from the Management API on this server with the operator's
 * token, never by the browser. Sent as the image it is, `nosniff`, under a policy that allows nothing, so it is only
 * ever an image. The page names it by its version (`?v=`), so a new logo is a new address.
 */
export async function GET(): Promise<Response> {
  const { api, operator } = await signedIn();
  if (!operator.can("read:branding")) {
    return new NextResponse(null, { status: 403 });
  }
  try {
    const logo = await api.branding.logo();

    return new Response(logo.bytes, {
      headers: {
        "Content-Type": logo.type,
        "X-Content-Type-Options": "nosniff",
        "Content-Security-Policy": "default-src 'none'; sandbox",
        "Cache-Control": "private, max-age=3600",
      },
    });
  } catch (error) {
    if (isManagementError(error, "not_found") || isManagementError(error, "invalid")) {
      return new NextResponse(null, { status: 404 });
    }
    throw error;
  }
}
