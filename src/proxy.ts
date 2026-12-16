import { type NextRequest, NextResponse } from "next/server";

import { claviaFor } from "@/server/container";
import { siteFor } from "@/server/site";

/**
 * Pages a browser without a session may open: signing in and out, the signed-out page, and the key set Clavia reads
 * the dashboard's public key from.
 */
const PUBLIC = [/^\/auth\//, /^\/signed-out$/, /^\/\.well-known\/jwks\.json$/];

/**
 * Every dashboard response gets a Content-Security-Policy with a fresh nonce, which Next.js
 * puts on the scripts it renders — no other script runs. Form posts may leave for Clavia
 * only: signing out ends in a redirect to its logout endpoint, and Chromium checks
 * `form-action` along a form's whole redirect chain.
 *
 * A browser with no session cookie at all is sent to sign in straight away
 * (`hasSessionCookie`, which reads no store). That is only a shortcut: whether a session is
 * good is decided by the Data Access Layer (`src/server/operator.ts`) on every request, not here.
 */
export function proxy(request: NextRequest): NextResponse {
  const path = request.nextUrl.pathname;
  const isPublic = PUBLIC.some((pattern) => pattern.test(path));
  // The tenant the host stands for (`core/site.ts`); a host that stands for none is not found, but for the signed-out
  // page, which names no tenant and is what a health check asks for on the container's own address.
  const host = request.headers.get("host");
  const clavia = claviaFor(host);
  if (clavia === null && path !== "/signed-out") {
    return new NextResponse("Not found.", { status: 404, headers: { "Cache-Control": "no-store" } });
  }

  if (clavia !== null && !isPublic && request.method === "GET" && !clavia.core.hasSessionCookie(request)) {
    const signIn = request.nextUrl.clone();
    signIn.pathname = "/auth/sign-in";
    signIn.search = "";
    if (path !== "/") {
      // As the browser sees the page, under the basePath: the SDK's routes send it back there.
      signIn.searchParams.set("return_to", request.nextUrl.basePath + path + request.nextUrl.search);
    }

    return NextResponse.redirect(signIn);
  }

  const nonce = Buffer.from(crypto.getRandomValues(new Uint8Array(16))).toString("base64");
  const policy = contentSecurityPolicy(nonce, siteFor(host)?.issuer.origin ?? null);
  const forwarded = new Headers(request.headers);
  forwarded.set("x-nonce", nonce);
  forwarded.set("x-dashboard-path", path + request.nextUrl.search);
  forwarded.set("Content-Security-Policy", policy);

  const response = NextResponse.next({ request: { headers: forwarded } });
  response.headers.set("Content-Security-Policy", policy);

  return response;
}

/** The policy, form posts allowed to leave for `issuerOrigin` alone: the issuer of the tenant the host stands for. */
function contentSecurityPolicy(nonce: string, issuerOrigin: string | null): string {
  const development = process.env.NODE_ENV === "development";
  const issuer = issuerOrigin === null ? "" : ` ${issuerOrigin}`;

  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${development ? " 'unsafe-eval'" : ""}`,
    // Radix positions popovers with inline styles, and sonner injects its stylesheet.
    "style-src 'self' 'unsafe-inline'",
    // Profile pictures come from wherever a provider hosts them.
    "img-src 'self' data: https:",
    "font-src 'self'",
    `connect-src 'self'${development ? " ws: wss:" : ""}`,
    `form-action 'self'${issuer}`,
    "frame-ancestors 'none'",
    "base-uri 'none'",
    "object-src 'none'",
  ].join("; ");
}

export const config = {
  matcher: [
    {
      source: "/((?!_next/static|_next/image|clavia-icon.svg).*)",
      missing: [
        { type: "header", key: "next-router-prefetch" },
        { type: "header", key: "purpose", value: "prefetch" },
      ],
    },
  ],
};
