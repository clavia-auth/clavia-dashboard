# Clavia Dashboard

The administration console of [Clavia](https://github.com/clavia-auth/clavia), the open-source
OAuth 2.1 / OpenID Connect authorization server. Operators sign in through Clavia itself and
manage users, applications, APIs, roles and connections, and read the audit log, all through
Clavia's Management API.

It is a Next.js 16 application. It runs as a backend for frontend: the browser holds only an
opaque session cookie, and every token stays on the server.

## Getting started

You need Node 22.12 or later and a local Clavia (see its README). With Clavia's stack running:

```sh
make up install key migrate seed   # in the Clavia repository; `seed` prints the values below
```

```sh
npm install
cp .env.example .env.local  # then set DASHBOARD_SESSION_SECRET, and the domain if not clavia.test (prefer `.test` to `.local`: see Clavia's README)
# Node trusts the two local authorities Clavia's certificates come from: mkcert's, and Clavia's tenants CA
# (its setup-ssl.sh; here with Clavia's checkout beside this one). NODE_EXTRA_CA_CERTS takes one file.
mkdir -p ~/.local/share/clavia
cat "$(mkcert -CAROOT)/rootCA.pem" ../clavia/certs/tenants-rootCA.pem > ~/.local/share/clavia/dev-cas.pem
export NODE_EXTRA_CA_CERTS="$HOME/.local/share/clavia/dev-cas.pem"
npm run dev
```

Node reads `NODE_EXTRA_CA_CERTS` only when it starts, so put the `export` in your shell's profile and start
`npm run dev` from a new shell. With mkcert's root alone, the system tenant works but a tenant's does not: its
dashboard is a 404, and signing in to it ends on "Clavia cannot be reached" (`UNABLE_TO_GET_ISSUER_CERT_LOCALLY`).

Open <https://management.clavia.test/dashboard> and sign in as `dev@clavia.test` /
`devpassword`. Clavia's Caddy serves the dashboard under `/dashboard` on the management host
and forwards it to port 3000. Set `CLAVIA_DASHBOARD_UPSTREAM` if your dashboard runs elsewhere.

### Settings

| Variable                         | Meaning                                                             |
| -------------------------------- | ------------------------------------------------------------------- |
| `CLAVIA_ISSUER`                  | Clavia's issuer, as its discovery document states it                |
| `CLAVIA_CLIENT_ID`               | The dashboard's confidential client                                 |
| `CLAVIA_CLIENT_SECRET`           | Its secret at the system tenant, until that client moves to the key |
| `DASHBOARD_CLIENT_KEY`           | The dashboard's private key (a JWK, as JSON), for every tenant      |
| `CLAVIA_MANAGEMENT_API`          | The Management API's identifier, which is also where it is served   |
| `DASHBOARD_URL`                  | Where browsers reach the dashboard, base path included              |
| `DASHBOARD_SESSION_SECRET`       | 32 random bytes, base64url: the key session records are sealed with |
| `DASHBOARD_REDIS_URL`            | Where sessions are kept                                             |
| `DASHBOARD_SESSION_LIFETIME`     | Optional, seconds: a session's longest life (default 8 hours)       |
| `DASHBOARD_SESSION_IDLE_TIMEOUT` | Optional, seconds: how long a session lasts unused (default 1 hour) |

**Every tenant.** With `DASHBOARD_CLIENT_KEY`, one deployment serves every tenant of Clavia on that tenant's own
management host: `management.{slug}.{domain}/dashboard` signs in with `auth.{slug}.{domain}` and its `clavia-dashboard`
client, which authenticates by this key (`private_key_jwt`). The public half is served at
`{DASHBOARD_URL}/.well-known/jwks.json`; point Clavia's `CLAVIA_DASHBOARD_JWKS_URI` at it, then run
`bin/clavia dashboard:register` (Clavia's `docs/PRODUCTION.md` §7). Make the key with
`node -e 'const {privateKey}=require("crypto").generateKeyPairSync("ec",{namedCurve:"P-256"});console.log(JSON.stringify({...privateKey.export({format:"jwk"}),kid:"dashboard-1"}))'`.
The system tenant's client keeps `CLAVIA_CLIENT_SECRET` while it is set; once Clavia runs
`dashboard:register --include-system`, set `CLAVIA_CLIENT_ID=clavia-dashboard` and remove the secret.

The other settings (`CLAVIA_ISSUER`, `CLAVIA_CLIENT_ID`, `CLAVIA_MANAGEMENT_API`, `DASHBOARD_URL`) stay the system
tenant's: the dashboard works out every other tenant from the host a request comes to. Pointed at a tenant, they make
that tenant the dashboard's "system" one, and `management.{domain}/dashboard` a 404.

The settings are checked when the first request needs them, not at build time. The same build
therefore runs in every environment.

### Registering the client in production

`clavia seed-dev` registers the development client. A real deployment registers its own
confidential client with:

- grants `authorization_code` and `refresh_token`, and `client_secret_basic` authentication;
- the redirect URI `{DASHBOARD_URL}/auth/callback`;
- the post-logout redirect URI `{DASHBOARD_URL}/signed-out`;
- back-channel logout at `{DASHBOARD_URL}/auth/backchannel-logout`, with a session required.

The client holds no rights of its own. An operator may do whatever their roles grant on the
Management API, and the dashboard shows only what the operator's token allows: a section or an action whose scope the
token lacks is hidden or explained, never offered just to fail.

## Scripts

| Script          | What it does                                                          |
| --------------- | --------------------------------------------------------------------- |
| `npm run dev`   | The development server                                                |
| `npm run build` | A production build; `npm start` serves it                             |
| `npm run check` | Lint, type check and unit tests, as CI runs them                      |
| `npm test`      | The unit tests                                                        |
| `npm run e2e`   | The smoke suite in a browser, against a running dashboard (see below) |

### Tests

The unit tests cover the core and every adapter: the Management API adapter runs against recorded
responses, through `@clavia-auth/core/management`'s client. Signing in, sessions and refresh are
`@clavia-auth/next`'s and `@clavia-auth/core`'s, and tested there.

```sh
npm test
```

The smoke suite signs in through Clavia's real login page, opens every section and signs out:

```sh
npx playwright install chromium   # once
E2E_DASHBOARD_URL=https://management.clavia.test/dashboard npm run e2e
```

`E2E_EMAIL` and `E2E_PASSWORD` override the development operator.

## Updating the contract

The Management API's types and client come from `@clavia-auth/core/management`, generated there from
the document of the Clavia release it states. After Clavia's API changes, move to the core built from
that release:

```sh
npm install @clavia-auth/core@latest && npm run typecheck
```

The type checker then names every page the change touches.

## Architecture

See [docs/architecture.md](docs/architecture.md).

## Contributing

Work is planned on the [Clavia board](https://github.com/orgs/clavia-auth/projects/1), shared with
the server. [CONTRIBUTING.md](CONTRIBUTING.md) explains the board, what a pull request must meet,
and how Claude works the backlog with the `ticket-*` skills; [CLAUDE.md](CLAUDE.md) holds the
rules a change must keep, and [SECURITY.md](SECURITY.md) how to report a vulnerability.

## License

BSD 3-Clause, like Clavia.
