import type { NextConfig } from "next";

/**
 * The dashboard is served at `https://management.{domain}/dashboard/`, on the same origin
 * as the Management API it calls (Caddy routes `/dashboard/*` here and `/api/v1/*` to
 * Clavia). It is a backend for frontend: tokens never reach the browser.
 *
 * Cache Components and Partial Prefetching are off on purpose. Every page reads the
 * operator's session, and the Content-Security-Policy carries a per-request nonce
 * (`src/proxy.ts`), which Next.js can only apply to dynamically rendered pages. Pages
 * stream behind `loading.tsx` skeletons and `<Suspense>` boundaries instead.
 */
const publicHost = process.env.DASHBOARD_URL === undefined ? [] : [new URL(process.env.DASHBOARD_URL).hostname];
/**
 * Every tenant's own management host, `management.{slug}.{root}`, where the dashboard serves that tenant
 * (`core/site.ts`): the dev server refuses its scripts to a host it is not told of. `*` is one label, so a tenant's
 * sign-in host, `auth.{slug}.{root}`, is never among them.
 */
const tenantHosts = publicHost
  .filter((host) => host.startsWith("management."))
  .map((host) => `management.*.${host.slice("management.".length)}`);

const nextConfig: NextConfig = {
  basePath: "/dashboard",
  // The container image runs the traced server alone (`Dockerfile`), without `node_modules`.
  output: "standalone",
  // In development the browser reaches the dev server through Caddy, on the public host and on each tenant's.
  allowedDevOrigins: [...publicHost, ...tenantHosts],
  poweredByHeader: false,
  devIndicators: { position: "bottom-right" },
  reactStrictMode: true,
  typedRoutes: true,
  serverExternalPackages: ["ioredis"],
};

export default nextConfig;
