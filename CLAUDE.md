@AGENTS.md

# CLAUDE.md

Guidance for working in this repository: what the dashboard is, how it is built, and the rules a
change must keep. [`docs/architecture.md`](docs/architecture.md) explains the design in prose;
this file is the working reference.

Clavia Dashboard is the administration console of
[Clavia](https://github.com/clavia-auth/clavia), the OAuth 2.1 / OpenID Connect server.
Operators sign in through Clavia and manage users, applications, APIs, roles and connections,
and read the audit log, all through Clavia's Management API. It is a Next.js 16 application
running as a **backend for frontend**: the browser holds an opaque session cookie, and every
token stays on the server.

**The bar:** clean, robust, state-of-the-art code; a hexagonal core; a professional, smooth
interface. Next.js 16 differs from what most training data describes. The block imported above
from `AGENTS.md` applies: read the guide in `node_modules/next/dist/docs/` before using an API.

## Contents

1. [Working agreements](#working-agreements)
2. [Commands](#commands)
3. [Repository map](#repository-map)
4. [Architecture](#architecture)
5. [Authentication and sessions](#authentication-and-sessions)
6. [Reading and changing data](#reading-and-changing-data)
7. [Interface](#interface)
8. [Security](#security)
9. [Testing](#testing)
10. [Recipes](#recipes)
11. [Definition of done](#definition-of-done)
12. [Decisions and known pitfalls](#decisions-and-known-pitfalls)

---

## Working agreements

- **Work goes through the backlog and pull requests.** Claude takes an issue, works on a branch,
  commits, pushes and opens a pull request, then merges it itself, squashed, once every required
  check is green, unless the maintainer said to wait for their review. Claude never approves,
  pushes to `main` (a ruleset protects it) or bypasses a ruleset (`--admin`); a design's pull
  request is the maintainer's to merge, and a release tag waits for their go. The steps are
  skills in `.claude/skills/`: `ticket-pick`, `ticket-work`, `ticket-review`, `ticket-triage`,
  `ticket-design`, `ticket-release`; `CONTRIBUTING.md` describes the board they move issues on.
- **`.env` and `.env.local` are the maintainer's**, and hold secrets: never read them back into
  a file or a message. `.env.example` documents every setting.
- **`AGENTS.md` is written by `next dev`.** Leave its block as it is.
- **Signing in and the Management API's types come from the SDKs**: `@clavia-auth/next` and
  `@clavia-auth/core` (clavia's `docs/design/sdks.md`). The dashboard holds no protocol code of its
  own; a need the SDKs don't meet is an issue there, not a workaround here. Never hand-write types the contract
  already defines.
- **`npm run check` is green before anything is proposed.**

## Commands

| Command                           | What it does                                                                                         |
| --------------------------------- | ---------------------------------------------------------------------------------------------------- |
| `npm run dev`                     | Development server on port 3000; Clavia's Caddy serves it at `https://management.{domain}/dashboard` |
| `npm run build` · `npm start`     | Production build · serve it                                                                          |
| `npm run check`                   | Format check, ESLint, route types (`next typegen`) then `tsc`, unit tests: what CI runs              |
| `npm test` · `npm run test:watch` | Vitest                                                                                               |
| `npm run e2e`                     | Playwright suite against a running dashboard (`E2E_DASHBOARD_URL`, `E2E_EMAIL`, `E2E_PASSWORD`)      |
| `npm run format`                  | Prettier, 120 columns                                                                                |

Node needs to trust both local certificate authorities to reach Clavia in development: mkcert's (the system tenant's
hosts) and Clavia's tenants CA (`setup-ssl.sh` there; a tenant's hosts), in one bundle, since `NODE_EXTRA_CA_CERTS`
takes one file and is read only when Node starts:
`cat "$(mkcert -CAROOT)/rootCA.pem" ../clavia/certs/tenants-rootCA.pem > ~/.local/share/clavia/dev-cas.pem`, then
`export NODE_EXTRA_CA_CERTS="$HOME/.local/share/clavia/dev-cas.pem"`. With mkcert's alone, a tenant's dashboard is a
404 and its sign-in "unreachable".

## Repository map

```
src/
  core/          rules and ports: no Next.js, no fetch, no Redis
    operator.ts    Operator: who is signed in, and what their token's scopes let them do
    jwt.ts         decodeToken: a JWS or JWE's parts and claims, unverified, for the Tools
    endpoints.ts   endpointsOverview: the Endpoints page's addresses
    posture.ts     the overview's security posture: one line per check the Management API can answer
    webhooks.ts    a webhook's name and state, its failing notice, a delivery's state
    certificate.ts certificatePem: a signing key's certificate, as the Management API gives it, as PEM
    tenants.ts     tenantAccess: where a tenant is administered (its token endpoint, its own Management API)
    slug.ts        slugify: an identifier made from a name (a new tenant's slug, a new organization's name), which a
                   dialog fills as the name is typed (`useDerivedField`) until the operator writes their own
    custom-domains.ts a custom domain's state, its notice (missing record, lapsed), the records its zone needs
    drafts.ts      keepEdits: a form's draft over a newer copy of its record, after a save refused as changed meanwhile
    changed-meanwhile.ts the words for that refusal, naming the record
    client-grants.ts which applications may call which APIs, as themselves (client grants) or for people (user
                   grants): the rows of the grant tabs
    authorization/ an API's authorization model (its types, relations, OpenFGA's notation), the
                   ModelLanguage port, and subjects.ts: which ids a page of relationships names, by kind
    management/    the ManagementApi port, ManagementError, and schemas.ts: the contract's types by name
                   (from @clavia-auth/core/management)
  adapters/      the ports' implementations
    management-api/ ClaviaManagementApi (on @clavia-auth/core/management's client) and problem mapping
    openfga/       OpenFgaModelLanguage: OpenFGA's syntax transformer, map<any> bridged
  server/        composition root, data access layer, action helpers (server-only)
  proxy.ts       per-request CSP and nonce, early redirect to sign-in
  app/           routes
    auth/[action]/ sign-in, callback, sign-out, back-channel logout: @clavia-auth/next's routes
    signed-out/    the page after sign-out or a refused sign-in
    (console)/     the signed-in console: one folder per section
  components/
    clavia/        the Clavia design system: tokens.css, clavia.css and its components (Button, StatusChip, Card,
                   Tabs, Field, Switch, FilePicker, Notice, ConsequenceDialog, SecretOnce, the skeletons…), what every
                   page is made of
    shell/         the frame: navigation, top bar, operator's card, Find anything, providers (theme, toasts), shell.css
    app/           shared pieces built on it: page tabs, consequence actions, the claims table, the model editor,
                   relative times, the action hooks
    audit/         the audit log's rows and their detail, its kinds of event, the labels and the CSV
    webhooks/      the event picker and the types an endpoint can hear
    tools/         the developer pages' pieces: the Token inspector (read, build), a token's parts, Try a sign-in's
                   builder, Your session's Reveal
test/            Vitest: core/, adapters/, components/
e2e/             Playwright suite, run in CI against Clavia's end-to-end stack
docs/architecture.md
docs/RELEASING.md   how a release is made and what its workflow checks
Dockerfile         the production image (Next.js standalone, port 3000)
CHANGELOG.md       the release notes, one section per version
.claude/         the ticket-* skills and board.sh, which move work through the backlog
.github/         CI, the image, edge and release workflows, the @claude workflow, issue forms, the pull request template
```

## Architecture

A hexagon. Dependencies point inward:

- **`core`** imports only the SDKs' types. It holds the operator (`Operator.can(scope)`), the ports
  (`ManagementApi`, `ModelLanguage`) and their errors (`ManagementError`). No Next.js, no `fetch`, no
  Redis, no `process.env`.
- **`adapters`** implement the ports: `ClaviaManagementApi` (on `@clavia-auth/core/management`),
  `OpenFgaModelLanguage`.
- **Signing in, sessions and refresh** are `@clavia-auth/next`'s, on `@clavia-auth/core`, with the
  Redis stores of `@clavia-auth/core/redis`.
- **`server`** wires them (`container.ts`, the composition root, cached on `globalThis`), reads
  the settings (`config.ts`, zod-validated on first use, never at build time), and gives pages
  and actions their entry points: `signedIn()`, `load()`/`find()`, `perform()`/`parse()`. Every
  file imports `server-only`.
- **`app`** is the primary adapter: routes, pages and server actions. Only `server` and `app`
  know Next.js exists.

The Management API is reached only through the `ManagementApi` port. A page never calls
`fetch`, and never imports an adapter.

## Authentication and sessions

The dashboard is a confidential OAuth client of every Clavia tenant it serves, and signs operators in with
`@clavia-auth/next` on `@clavia-auth/core` (`server/container.ts`). **The tenant is the host's** (`core/site.ts`,
`server/site.ts`): `DASHBOARD_URL`'s host is the system tenant's, with `CLAVIA_ISSUER`, `CLAVIA_CLIENT_ID` and
`CLAVIA_MANAGEMENT_API`; with `DASHBOARD_CLIENT_KEY`, `management.{slug}.{root}` is the tenant `slug`'s, with
`https://auth.{slug}.{root}`, the client `clavia-dashboard` and `https://management.{slug}.{root}/api/v1/`, once that
issuer's discovery names itself (else the dashboard's `404`, as for any other host). Every page reads the tenant with
`site()`, never the settings' issuer, Management API or client. Two SDK clients: the system tenant's (`client_secret_basic`
while `CLAVIA_CLIENT_SECRET` is set, else the key) and every other tenant's (`issuerFor`, `private_key_jwt` by the
key, the tenant's Management API as `audience`); `claviaFor(host)` picks one, the routes, the proxy and the Data Access
Layer alike. The key's public half is `GET /.well-known/jwks.json`. A session is the issuer's that made it: the SDK
serves it on that host alone. `appUrl` is the tenant's management origin and `basePath` `DASHBOARD_URL`'s path
(`/dashboard`), so the SDK's routes are `/dashboard/auth/…`. The flow, as the SDK runs it:

1. **`GET /auth/sign-in`** sends the browser to Clavia: PKCE (S256), a state and a nonce, a pushed request,
   `openid profile email` plus every management scope, the Management API as `audience`. The attempt is kept
   for ten minutes, bound to the browser by a cookie. A refused sign-in (`signInFailed`) goes to
   `/signed-out?reason=…`, and the log names the reason only.
2. **`GET /auth/callback`**: the attempt is taken once, for the browser that started it; the code is
   redeemed and the ID token checked. The browser gets the session cookie: an opaque handle, `HttpOnly`,
   `Secure`, `SameSite=Lax`. `onSignedIn` keeps the time of the sign-in and the ID token's `amr` (how the operator
   signed in, for their card) in the session's `data`.
3. **Each request** reads the session once (`signedIn()`, React `cache`), with its access token, refreshed a
   minute before expiry under the session's Redis lock, so concurrent requests spend a rotated refresh token
   once. Sessions last eight hours at most (`DASHBOARD_SESSION_LIFETIME`) and one hour unused
   (`DASHBOARD_SESSION_IDLE_TIMEOUT`).
4. **`POST /auth/sign-out`** (same origin only): the session ends, the refresh token is given back, and the
   browser goes through Clavia's end-session endpoint to `/signed-out`.
5. **Step-up (RFC 9470).** When the Management API's `mfa_policy` is `required` and the operator's token came
   from a one-factor sign-in, or `phishing_resistant` and it came from a sign-in without a passkey, it answers
   `401` with `error="insufficient_user_authentication"` and `acr_values` (`phr` for a passkey). `perform()` and
   `load()` send the browser to `/auth/sign-in?return_to=…&acr_values=…` (`stepUp()` in `server/operator.ts`), and
   Clavia raises the session with one more factor, or a passkey the operator makes on the way if they hold none,
   instead of asking for the password. A session under a minute old (by the sign-in time in its `data`) is not sent
   round again: the refusal is shown.
6. **`POST /auth/backchannel-logout`**: Clavia's logout token is verified, accepted once, and every session it
   names ends.

Session records are sealed by the SDK under `DASHBOARD_SESSION_SECRET`; Redis (`DASHBOARD_REDIS_URL`) holds
the handle's digest, never the handle. The cookies are the SDK's: `__Host-` cookies on the whole
`management.{domain}` origin.

## Reading and changing data

### Pages

A page is an async Server Component:

```tsx
const { operator, api } = await signedIn(); // or a redirect to sign-in
if (!operator.can("read:connections")) {
  return <Restricted scope="read:connections" what="connections" />;
}
const connections = await load(api.connections.list());
```

- **`signedIn()`** is the data access layer: the operator and a Management API client bound to
  their access token. `proxy.ts` redirects a cookieless request early, but that only saves a
  render; `signedIn()` is the check.
- **`load()`** turns a missing resource into the page's 404 and an expired session into a new
  sign-in. **`find()`** does the same for a resource the URL names, and also treats an identifier
  Clavia refuses as malformed as a 404. Lists use `load()`, since a 422 there is a query bug.
- **Independent reads stream**: wrap each in its own `<Suspense>` with a skeleton (a list's `TableSkeleton`), so
  one slow or failing read does not hold the page. The console's `loading.tsx` (`PageSkeleton`) shows at once on
  every navigation; a section whose wait is narrower keeps its frame with a `loading.tsx` of its own (an API's
  authorization).
- **What the operator sees follows their scopes** (`operator.can()`): a section they cannot read
  is not in the navigation; an action they cannot take is hidden, or explained where its absence
  would confuse. Clavia enforces the same rules; the UI only avoids offering what would fail.

### Server actions

```ts
export async function updateRole(roleId: string, _: ActionState, form: FormData): Promise<ActionState> {
  const parsed = parse(roleSchema, { name: form.get("name"), description: form.get("description") ?? "" });
  if (!parsed.ok) return parsed.state;

  return perform(async ({ api }) => {
    await api.roles.update(roleId, parsed.data);
    refresh();
    return "Role saved.";
  });
}
```

- **Every input is parsed with zod** before Clavia sees it (`parse()`; its message is the first
  issue, plus "and N more").
- **`perform()` re-reads the operator**: the page that showed the form proves nothing. It maps a
  `ManagementError` to the form's state: field errors from the problem's pointers, a message
  naming the missing scope on a 403, a new sign-in on a 401. On `changed` (a record changed while
  the change was made, issue 256) it calls `refresh()` itself and answers `reloaded`, with the words its
  caller passes (`{ changed: changedMeanwhile("application") }`, `core/changed-meanwhile.ts`).
- **A form editing a record Clavia may refuse as changed meanwhile** (an application's or a sign-in
  method's `PATCH`) holds its draft with `useKeptDraft(copy, state, pending, keep)`: started again from
  each new copy and after every save that went through, even when the copy reads the same (a field Clavia never
  gives back, an OpenID provider's client secret, would otherwise stay typed and be sent again), except after a
  `reloaded` refusal, when the fields the operator changed keep their values
  over the current copy (`keepEdits()` in `core/drafts.ts`, read as the form compares them; `keptClaims()`
  claim by claim), and `ChangedMeanwhileNotice` says so. It sends only what changed (a rules module per
  form: `settings.ts`, `signed-requests/requests.ts`, `connections/[name]/settings.ts`), and dispatches its
  action by hand (`startTransition(() => submit(changes))`, or `FormData` built from the draft), never as the
  `<form action>`, which React follows with a reset of the fields.
- **`refresh()`** from `next/cache` re-renders the current route in the same round trip. Call
  `redirect()` outside `perform()`'s callback, after it returns.
- **`unstable_rethrow()`** first in any `catch` that could swallow Next's control flow
  (`redirect`, `notFound`).
- **Actions return `ActionState`** (`idle`, `success` or `error`, with `fields` and `at`); forms
  use `useActionState` and `useActionFeedback()` for the toast.
- **Take identifiers, not records**: an action receives the id and the change, and Clavia decides
  the rest.

### The contract

The Management API's types come from `@clavia-auth/core/management`, generated there from the document of the
Clavia release it states (`CONTRACT_RELEASE`). `src/core/management/schemas.ts` gives them their names (`User`,
`Client`, `Role`, `AuditEvent`, `Page<T>`…) and re-exports `MANAGEMENT_SCOPES`. After Clavia's API changes: move
to the core built from that release, `npm run typecheck`, and fix what it names. `ClaviaManagementApi` calls the
SDK's client with the operator's own access token (`createManagementClient({ baseUrl, accessToken })`), and maps
its refusal to `ManagementError` kinds: `unauthenticated` (401), `step_up_required` (401 with
`insufficient_user_authentication`, carrying the `acr_values`), `forbidden` (403, with the scope from
`WWW-Authenticate`), `not_found`, `conflict` (409), `changed` (the 409 of `PATCH` clients and connections, which
the contract documents as the record changed meanwhile: `call(…, "changed")`), `invalid` (400, 415, 422, with fields), `rate_limited` (429),
`service_unavailable` (503), and `unavailable` for anything else, without echoing the body.

## Interface

- **The Clavia design system** (`src/components/clavia/`, from https://claude.ai/artifact/2Q7Dtbv8yBrcokry8njkgV)
  is what every page is built from (clavia-auth/clavia#406): its tokens, light and dark (`tokens.css`, the only file
  with a raw colour), its components' styles (`clavia.css`, class selectors only) and its components
  (`@/components/clavia`). There is no other UI library and no utility CSS: a layout a page needs is a `cl-` class
  (`cl-flow` for a page's parts one under another, `cl-columns`, `cl-stack`, `cl-inline`), added to `clavia.css`
  when none fits. Follow its page rules: a list is one table whose name opens the thing; a
  thing has a More menu whose destructive actions come last; a settings page saves through the `ChangeBar`; anything
  that cannot be undone goes through `ConsequenceDialog` with the thing's name to type; a secret handed out goes
  through `SecretOnceDialog`; a read-only form shows a `Notice` naming the scope. Its type styles are classes with
  the components' prefix (`cl-page-title`, `cl-body`). Inter and JetBrains Mono are next/font's, self-hosted.
- **The base** (`src/app/globals.css`): elements start from nothing (no margin, padding, border or list marker;
  controls in the page's type) in the `base` cascade layer, so any class beats it; the body is the ground, ink and
  type of the tokens. **The palette** is Clavia's logo, in `tokens.css` (`--brand`, `--brand-deep`, `--brand-gold`,
  the action, focus and state colours); every pair passes WCAG AA. Name a token, never a raw colour.
- **Fluid, never blocking**: the console's skeleton on every navigation, Suspense around independent reads,
  `useOptimistic` for toggles, transitions around search and filters, toasts for outcomes (sonner, in the tokens:
  `components/shell/providers.tsx`; `useActionFeedback()`). Something that cannot be undone goes through a
  `ConsequenceDialog`.
- **A list on the Clavia design system** (Users first): a `cl-head`, then one flush `Card` with a `cl-toolbar` holding
  its `SearchField` (debounced, drives `?q=`, follows the address when a link clears it), a `cl-table` in a
  `cl-table-wrap` whose name cell is the link (the chevron repeats it, hidden from assistive technology), and its
  `Pager`. A filter appears only where the Management API filters: never one page filtered in the browser. An empty
  list says what to do and never repeats the head's action (#212): the head holds the page's one button, and only a
  page with no head action gives its empty state one. A whole-page test proves an action appears once
  (`test/support/settled.ts`: `settledMarkup()` renders the page with its streamed list, `buttonsNamed()` counts).
- **Sign-in methods** (connections, `app/(console)/connections/`): the whole list comes at once, so its search and
  kind filter run on the server over all of it; the state's one word (On, Off, Needs setup), a token's and a
  certificate's expiry are rules in `core/connections.ts`. A method's page is a layout with tabs (Settings, Identity
  provider for SAML, Provisioning, Activity); switching it on or off is More's, never a settings field. The SCIM base
  URL is `/scim/v2` on the Management API's host, as Clavia hands it out with each token.
- **Keys** (`app/(console)/keys/`): one page, a tab per kind of key (`/keys`, `/keys/encryption`, `/keys/saml`), each
  page wrapping itself in `KeysFrame` with the three lists' counts (`keyCounts()`, each list read once per request); a
  list a key management service holds (`409`) is said in place of the table. The signing keys' posture line is
  `signingPosture()` in `core/keys.ts`: a next key published for longer than relying parties keep the key set (an hour)
  is in place. Each dialog's words are built in `keys/words.ts` and handed to a `ConsequenceButton`; Rotate… dates when
  the active key leaves the key set (its `retires_until`), and the two revocations (`RevocationButton`) ask Clavia how
  many live access tokens they revoke when the dialog opens (`revocationCount`, `GET /signing-keys/{kid}/revocation`):
  "12 tokens" counted exactly, "about 1,900" estimated. **Self-registration** (`app/(console)/self-registration/`) reads
  how registration is open (`off`, `token`, `open`) and how long unused registrations are kept from the Management API
  (`GET /client-registration`), the endpoint's address from discovery (`server/discovery.ts`), and filters the tokens by
  state (`?state=`).
- **A settings page saving as a whole** (a role's Permissions first): the editor keeps the choice in the browser, and
  the `ChangeBar`, placed last in the page's column, appears with the first change; its words say what saving does to
  the people concerned (`roles/words.ts`, `changeBarText`). A save that takes something live away from people goes
  through a `ConsequenceAction` first; one that only adds, or that reaches nobody, saves at once.
- **An application's Settings** saves the same way: one form of cards, the draft held in the browser and compared
  with Clavia's copy by plain rules (`applications/[clientId]/settings.ts`: what counts as a change, what the
  `ChangeBar` says, which changes ask first and what they break), saved as one PATCH of what changed. A change that can
  break something live (an application's DPoP, PAR or sign-in strength) goes through a `ConsequenceDialog` before it is
  sent; the form starts again from Clavia's copy whenever that changes, except after a save refused because the
  application changed meanwhile, when the operator's changes are kept over it (`useKeptDraft`). Creating a thing with more than a few fields is
  a page of its own (`/applications/new`), not a dialog.
- **An API's page** (`app/(console)/apis/[apiId]/`): the header names the audience, Roles enforced, the token format
  and whom it admits; More holds Delete API…, which counts the applications and people who lose access when it opens
  (`accessAtStake`, rules in `core/api-access.ts`): the people from the roles Clavia lists on the API with their
  `user_count`, a range when someone may hold two of them, never read holder by holder. Settings saves through one
  `ChangeBar` (`settings.ts`), asking first for what can stop something live (JWT to opaque, roles enforced, unvetted
  applications refused, a stronger sign-in) and saying what the API must then do. Permissions saves whole with its
  card's button, a removal confirmed with the roles (and their holders) and grants that lose it, read while the tab
  shows (`holdersOnApi`). Machine access and Access for people are
  `ClientGrantEditor` cards; switching whom the API admits is confirmed both ways (`user-access/words.ts`). Claims is
  `ClaimsTable`; Activity the API's own events (grants and tokens are recorded against the application).
- **The overview** (`app/(console)/page.tsx`, its parts in `app/(console)/_overview/`): the security posture first
  (`core/posture.ts`: provisioning tokens Clavia flags as expiring, failing webhooks, the signing keys' rotation, the
  Management API's sign-in strength, breached-password screening (`GET /password-screening`), applications without
  PKCE; each check only with its scope, the attention lines shown and every check on demand, a line's one action a link
  to where it is done), then the figures, then the week's
  sign-ins, why sign-ins were refused and what changed recently. **A figure opens the set it counts**: each is a link
  to the list it counts, with the same filters and period (`_overview/figures.ts`; the audit log reads `period=24h` from
  when it renders, as the figure counts from when the overview did), a test parsing each link with the audit log's own
  `queryFrom()`. A tile's caption is about the set the tile opens: under the sign-ins, their share with a second factor
  (`amr=mfa` over the same count, the sign-ins' own total read once; "No sign-ins in the last 24 hours" rather than a
  share of nothing); under the people, how many joined this week (`created_since`, the week starting on Monday at
  midnight UTC, as the chart cuts its days: `weekStart()`). A caption a Clavia without the filter refuses (`400`), or a
  token without its scope (`403`), is left out, never an error (`leftOutIfRefused()` in `_overview/data.ts`). The
  refusals are read (the latest 500) and grouped by the reason Clavia records on each; the audit API does not
  aggregate. A part the operator's scopes keep from them is left out and a notice names its scope. Nothing is shown that
  the Management API does not say.
- **The developer pages**: Endpoints starts with the issuer and discovery (`endpointsOverview()`), then what discovery
  publishes and what Clavia serves on the Management API's host (SCIM, and the Authorization API only where Clavia
  registered it); the **Token inspector** (`/tools/token-inspector`, was `/tools/jwt`) reads or builds a token in the
  browser (`?mode=build`); **Try a sign-in** (`/tools/try-sign-in`, was `/tools/authorization-request`) builds the
  request, opens it and redeems the code; **Your session** reveals the token only on demand, behind its warning. The old
  addresses redirect permanently.
- **The audit log** (`app/(console)/audit/`): Event, Outcome and Period are native selects driving the address; the
  Event filter offers kinds of event (`?event=`, `components/audit/filters.ts`: lists of types Clavia filters on in one
  `type` parameter, at most 1024 characters) above the single types (`?type=`). Every `AuditTargetType` is applied with
  its id (`queryFrom()`); what no select shows (the target, the person, the application) is a chip (`chips.ts`). Each
  row is worked out on the server (`auditRow()`, `components/audit/rows.ts`) and its chevron opens the event whole
  (`AuditEventDialog`). Export CSV is the `audit/export` route, streamed from Clavia a hundred at a time and refused
  past `MAX_EXPORTED_EVENTS` (10,000), which the button says before it is clicked. Any time is the default period, so a
  page's "Open in the audit log" shows everything about its subject.
- **Webhooks** (`app/(console)/webhooks/`): the list (twenty at most, all at once), then a webhook's page whose head
  carries its state (`core/webhooks.ts`) and, while deliveries fail, a notice quoting the latest delivery's answer and
  the day Clavia switches it off (five days after the first failure). Tabs Settings, Deliveries, Activity (the last two
  need `read:audit_events`: they name audit events). More (`webhookMenu()` in `words.ts`): Send a test event at once
  (said disabled while it is off: Clavia's `409`), Rotate the signing secret… then the secret in `SecretOnceDialog`,
  Switch on…/Switch off…, Delete webhook… with the name typed. Adding one, or changing its address or events, needs
  `read:audit_events` beside the write scope.
- **Tenants** (`app/(console)/tenants/`, the Instance group): the system tenant's Management API alone holds
  `read:tenants`, so the section shows only on the system tenant. The list (newest first, the system tenant among them,
  searched by slug and name), Create tenant in a dialog (name, then the slug `slugify()` makes of it, which the operator may change, and an
  optional administrator's address), then the
  bootstrap client's secret in `SecretOnceDialog` with the tenant's token endpoint and Management API
  (`tenantAccess()`) and how the invitation went; the dashboard keeps the secret nowhere. A tenant's page: its slug,
  issuer and hosts, which never change, its name in a card of its own (Rename tenant), and More's Delete tenant… with the
  slug typed, never offered for the system tenant (Clavia's `409`). The tenant's own accounts and applications are its
  own Management API's: the dashboard serves the system tenant alone. **Keys at the provider** (Clavia 0.21,
  `tenant-keys-card.tsx`, rules in `core/tenant-keys.ts`): on another tenant's page, a row per kind (signing,
  encryption, the SAML pair, which Clavia takes only together), kept in Clavia's database or at the provider with its
  references; Name at the provider…/Change… (`KeyReferencesDialog`, fields `{usage}/active|next|retired` as Clavia
  points its refusals). Whether a backend is at a provider is read from the system tenant's own key lists (`409` there,
  `keys/data.ts`), unknown without `read:signing_keys`, when every kind is offered and Clavia answers. The first move of
  a kind asks for an acknowledgement: there is no way back.
- **Custom domains** (`app/(console)/custom-domains/`, the Sign-in pages group, every tenant): the list (twenty at most,
  all at once, by name), Add custom domain in a dialog (the host name alone), which leads to the domain's page. There:
  its state (`core/custom-domains.ts`: Pending, Verified, Record missing for…, Lapsed), a notice while there is
  something to do (a missing record dated to the day it stops serving, seven days after), the records its zone needs
  as copyable rows (`recordsToPublish()`: the `TXT` record, and the `CNAME` to the server's edge unless the server
  names none, when custom domains are off there), Verify while there is something to look for (Clavia's `409` for a
  record not found said as what to check), and More's Delete custom domain… with the domain typed. The e2e test
  publishes the record in the stack's DNS zone (`e2e/zone.ts`, the file beside `E2E_CLAVIA_SEED`, as clavia's scenarios
  write it).
- **Branding** (`app/(console)/branding/`, the Sign-in pages group, every tenant): tabs Look and Stylesheet. Look
  (the shared `look-form.tsx` at the console's root, read on the server by `server/look.ts`'s `readLook()`, an
  organization's Branding tab its other user: no name field there, each empty value the tenant's, its `fallback`)
  sends only what changed (`before_…` fields, each value emptied a `null`, a background's scheme on
  its own), a logo chosen with it, beside `SignInLikeness` (`components/app`, shared with an application's Branding)
  in both schemes (`data-theme` on the likeness, the background as its style); a background's contrast with the pages'
  text is `backgroundContrast()` in `core/branding.ts` (`PAGE_INK`, 4.5:1), as Clavia judges it. Stylesheet edits in
  `ModelEditor` with `plain` (no model colouring), lists each refusal (`saveStylesheet`'s `problems`, a `FieldProblem`'s
  `line` where the SDK gives it) and starts over from Clavia's copy once saved (`useStartOver` on its version). The logo
  is read through `branding/logo/route.ts`, as an application's is.
- **Organizations** (`app/(console)/organizations/`, the People group): the list (paged, searched by name and display
  name, newest first), Create organization in a dialog (optional display name, then the name `slugify()` makes of it,
  which the operator may change; without a display name Clavia takes the name), which leads to its page. A layout with Settings (name and display name in one card, metadata in the shared
  `MetadataForm`, the history) and Members (paged; `PeoplePicker` to add several at once; each member's Roles and
  Remove…). A member's page (`members/[userId]`) shows the roles given within the organization and changes them with the
  shared `RolesEditor`: Clavia gives and takes them one change at a time, so `replaceMemberRoles` sends the difference
  (the new ones in one call, then each taken). More's Delete organization… asks for its name. A person's page has an
  Organizations tab (`users/[userId]/organizations`, `read:organizations`), and its Roles tab a choice of where
  (`?organization=`, `OrganizationFilter`, among the person's own organizations only: any other id shows everywhere).
  An application's Settings carry `organization_usage` in a card of its own; narrowing it (to never, or to always)
  asks first, in `settings.ts`.
- **Shared pieces**: on the Clavia design system, `PageTabs` (a thing's tabs, the open one from the address),
  `ConsequenceAction` (a `ConsequenceDialog` that runs a server action and toasts its outcome), `ConsequenceButton`
  (the button that opens one, for an action on a table's row or a whole card), the design system's
  `MoreMenu` for a thing's actions (destructive ones last), `ClientGrantEditor` (one card per application and API,
  the same on the application's APIs tab and the API's applications tabs; a system API's gives the `bin/clavia`
  command), `ClaimsTable` (custom claims as a table, a dialog per claim, a preview from a real person), at the console's root
  `PeoplePicker` (find people by address and choose several: a role's holders, an organization's members; `findUsers` in
  `find-people.ts`), `RolesEditor` (exactly the roles someone holds: a person's, a member's within an organization) and
  `MetadataForm` (operators' metadata as fields or JSON, replaced whole: an account's `app_metadata`, an organization's
  `metadata`), each given its words and a server action bound to whose it is, `Restricted`
  (the design system's empty state naming the scope that is missing), `RelativeTime` ("3 minutes ago", the exact
  instant in its title once the browser runs) and `TokenPager` (a list paged by the engine's token).
- **The shell** (`components/shell/`, on the Clavia design system, `shell.css`): `navigation.ts` lists the sections,
  in their groups (People, Apps & APIs, Security, Developers), with the scope each needs; the navigation and the
  finder read it, and a section's title is its page's heading. **Find anything** (⌘K, `command-menu.tsx`) searches
  people, applications, APIs and roles through one server action (`app/(console)/find.ts`: each kind only with its
  scope, five of each, a failed kind said and the others kept; the rules in `core/finder.ts`) and the pages in the
  browser. A result's actions are links asking the item's page to open a confirmation (`?do=`, read by
  `useRequestedDialog`; a button on the page asks the same with `requestDialog()`); nothing is done from the finder.
  Closing one takes `do` out of the address with `history.replaceState`, which Next's router follows: no request, no
  history entry. A section with something needing the
  operator shows a count (`core/attention.ts`: webhooks failing, no next signing key), read by `server/attention.ts`
  and streamed, so it never holds or fails the page. The top bar always names the deployment beside the issuer's host
  (`DASHBOARD_ENVIRONMENT`, else Development on a host reserved for testing and Production otherwise:
  `core/environment.ts`) and says how long the session has left, in the browser's clock. The operator's card
  holds the theme (light, dark, system, next-themes) and Sign out. Below 900 px the navigation is a bar of the
  brand, Find anything as an icon (named by its `aria-label`) and Menu, behind which the sections open; no page
  scrolls sideways at 390 px (`e2e/phone-width.spec.ts`).
- **Accessibility**: landmarks (`<nav aria-label="Sections">`, `main`), `aria-current` on the
  active section, every control labelled, focus visible. The Playwright suite selects by role and
  label, so an inaccessible control fails it.
- **Words**: plain and specific. Name what happened and what to do ("Your roles do not grant
  update:roles, which this needs.").

## Security

- **No token reaches the browser.** Server Components and actions call Clavia from the server;
  the browser talks to the dashboard only. The one exception is Your session's _Reveal_
  (`revealAccessToken()`), the operator asking for their own access token: only Your session calls
  `sessionAccessToken()`, and the page itself renders the token decoded, never compact.
- **Content-Security-Policy per request**, from `proxy.ts`: a fresh nonce,
  `script-src 'nonce-…' 'strict-dynamic'` (plus `'unsafe-eval'` in development), no inline
  script, `frame-ancestors 'none'`, `base-uri 'none'`, `object-src 'none'`. `form-action` names
  Clavia's origin too: Chromium checks it along a form's whole redirect chain, and sign-out
  redirects there.
- **Server actions are untrusted entry points**: authenticate (`perform`), validate (zod), take
  identifiers. Next checks `Origin` against `Host`, which is why Clavia's Caddy forwards `Host`
  unchanged.
- **Redirects and the callback's address come from `DASHBOARD_URL`** (the SDK's `appUrl` and `basePath`),
  never from the forwarded request line.
- **Cookies** are the SDK's `__Host-` cookies (`HttpOnly`, `Secure`, `SameSite=Lax`, `Path=/`, no `Domain`),
  on the whole `management.{domain}` origin rather than `/dashboard` alone. The Management API on the same
  origin reads bearer tokens only, never a cookie, so it can do nothing with them; and the `__Host-` prefix
  stops a sibling subdomain from planting a cookie of its own (session fixation).
- **Never log a token, a handle or a session record.**

## Testing

- **Unit tests** (`test/`, Vitest): the core's rules (`Operator`, the endpoints overview, the
  authorization model…); `ClaviaManagementApi` against recorded responses, through the SDK's client; the
  refusal mapping (`problems.ts`). Sign-in, sessions and refresh are tested in the SDKs.
- **End-to-end tests** (`e2e/`, Playwright): sign in through Clavia's real login page, open every
  section, use the command menu, hit a 404, sign out and back in. Clavia asks the operator for a second
  factor (the Management API's `mfa_policy`), so the first sign-in enrols an authenticator app (`e2e/totp.ts`
  computes its codes) and keeps the key and the recovery codes in `e2e/.auth/` (`e2e/second-factor.ts`); each
  later sign-in answers the challenge with a recovery code, which works once. Clavia's pages are found by what Clavia
  keeps stable (`e2e/support.ts`): a form's action, a field's name, a `data-` attribute its scripts read; never by
  their words, which Clavia rewords and translates. Against a development stack kept
  between runs, whose operator is enrolled already, set `E2E_TOTP_SECRET` to the key of their authenticator.
  A test that needs something arranged without a screen (an operator of its own, a session ended from
  elsewhere) calls Clavia's Management API as the machine client `seed-dev` made (`e2e/clavia.ts`, from the file
  `E2E_CLAVIA_SEED` names: clavia's `test/e2e/.work/seed.txt`); without it those tests are skipped. The webhooks test
  registers an endpoint at the stack's receiver (`CLAVIA_E2E_RECEIVER=1` in clavia's `up.sh`; `E2E_RECEIVER_URL`
  says where the tests read what it was sent) and checks the deliveries' signatures (`e2e/standard-webhooks.ts`). The step-up test
  changes the Management API's MFA policy, which is for everyone, so it is a Playwright project of its own that
  runs after the others (`playwright.config.ts`), one test at a time, and puts the policy back whatever happens; so
  does the password pool's passkey offer. The step-up to a passkey (`phr`) makes one with a virtual authenticator
  (`addVirtualAuthenticator`, Chrome DevTools Protocol's WebAuthn domain). The open registration test registers a
  client with no initial access token, which clavia's end-to-end stack allows (`CLAVIA_CLIENT_REGISTRATION=open`
  in its `test/e2e/e2e.env`). It waits out the
  minute a young session is not sent round (`STEP_UP_GRACE`), so it is the slow one.
  The **End to end** workflow runs the suite on every pull request against Clavia's stack (`test/e2e` in
  clavia, `docs/design/end-to-end-scenarios.md` there): Clavia's `:edge` image and this pull request's image,
  behind Caddy with a test certificate. To run it as CI does, check clavia out, `CLAVIA_E2E_DASHBOARD=1
CLAVIA_E2E_DASHBOARD_IMAGE=<your image> test/e2e/up.sh`, add its names to `/etc/hosts`, and `npm run e2e`.
  By hand, against a live stack: `make up && make seed` in Clavia, then `npm run dev`.
- `server-only` is aliased to a no-op in Vitest (`test/support/server-only.ts`).

## Recipes

- **A section**: a folder under `src/app/(console)/` (`page.tsx`, `actions.ts`; a `loading.tsx` only where its wait
  is narrower than the console's),
  an entry in `components/shell/navigation.ts` with the scope it needs, an e2e case in
  `e2e/console.spec.ts`.
- **A detail page**: `[id]/data.ts` (a cached `find()` of the resource), `[id]/layout.tsx` with
  `PageTabs`, one page per tab.
- **A mutation**: a zod schema, an action through `perform()`, `refresh()`, a form using
  `useActionState` and `useActionFeedback()`.
- **A new Management API operation**: move to the `@clavia-auth/core` that has it, add the method to the
  `ManagementApi` port and to `ClaviaManagementApi` (calling the SDK's method), with a test.
- **A setting**: a field in `server/config.ts`'s zod schema and a documented line in
  `.env.example`.
- **A component**: in `components/clavia`, exported from its `index.ts`, its styles a `cl-` class in `clavia.css`
  (tokens only, class selectors only: `test/components/clavia.test.tsx` checks both), with a test there.

## Definition of done

1. `npm run check` is green, and `npm run build` succeeds.
2. Rules in `core` and every adapter have unit tests; a new section has a smoke test.
3. The page works in light and dark mode, at phone width, by keyboard, with no browser errors.
4. What the operator cannot do is hidden or explained, never offered just to fail.
5. `docs/architecture.md` and this file are updated when a rule or the design changes.

## Decisions and known pitfalls

- **Cache Components and partial prerendering are off**: a nonce per request needs dynamic
  rendering, and every page is personal and live anyway. Smoothness comes from streaming and
  skeletons instead.
- **`proxy.ts`** is Next 16's name for middleware.
- **`basePath: "/dashboard"`**: links and `redirect()` take paths without it; cookies and
  external URLs include it. `typedRoutes` is on, so a path built at runtime needs `as Route`.
- **A Server Component cannot import a value from a `"use client"` module**: shared constants go
  in a plain module (as `components/audit/describe.ts` does).
- **An audit event's type, or its target's, may be one the dashboard does not know**: Clavia can
  record a type before the contract names it. Read them through `describeEvent()`, `targetLabel()`
  and `targetHref()` (`components/audit/describe.ts`), which show an unknown one under its own name,
  never by indexing a table of the known ones.
- **A dialog opened from a More menu item** is rendered outside the menu and controlled (see
  `ConsequenceAction`), or it unmounts when the menu closes.
- **Never key the component that holds a save's outcome on what it saves.** `refresh()` brings the
  new page back in the same render as `useActionState`'s outcome: a form keyed on the saved value is
  remounted, starts again at idle, and no toast says the save went through; one holding its outcome in
  `useState` keeps it only because React happens to render it first. To start the fields again from
  Clavia's copy, key only them: a documented `version` prop on their container (the authorization
  form), or a child component holding their state (`MetadataForm`); or, where the draft is the
  component's own state, `useStartOver(version, reset)` (the grants, the sign-in methods), or `useKeptDraft`
  where a save can be refused as changed meanwhile (an application's settings, look, claims and signed requests, a
  sign-in method's settings).
  A list keys its items on what identifies them, never on what they save.
- **A slow DNS lookup looks like a timeout**: Node resolves names in a pool of four threads, so on
  macOS a `.local` Clavia domain (resolved through Bonjour) makes parallel API calls time out.
  Use `.test`.
- **An API's fine-grained authorization** (its Authorization tab) goes through the Management
  API alone, never the Authorization API: the dashboard speaks for no API. Its views are one
  segmented choice of links (`.cl-segmented a`), never a second row of tabs. The model is edited in
  OpenFGA's language in a CodeMirror editor (`components/app/model-editor.tsx`, which loads
  `model-code-editor.ts` with `import()`: never import it statically, or the editor joins every
  page's bundle), coloured by the dashboard's lexer (`model-syntax.ts`, one `cl-code-*` class per
  kind), checked as it is typed by a server action and converted on the server (`modelLanguage()`);
  the versions and the relationships page by the engine's token (`TokenPager`), and `fromEngine()`
  turns "no store", "no engine" and "the engine does not answer" into what the view shows. A page of
  relationships names its people, applications and roles with one list read by `ids` per kind
  (`subjectNames()`, each kind with its own scope; `idsToName()` sends only ids in their kind's form, never
  the wildcard, so Clavia never refuses the read), and a decision shows the model version its answer names
  (`context.model_id`), never the model in force read apart. The confirmations' words are in
  `authorization/words.ts`.
- **The dashboard asks for every scope the contract lists** (`REQUESTED_SCOPES`), so a Clavia that
  has not registered one refuses the sign-in (`invalid_scope`): after copying a contract that adds
  a scope, `management-api:register` must have run on the Clavia the dashboard signs in to.
- **The development stack** is Clavia's: `make up && make seed` there prints this dashboard's
  settings, and its Caddy forwards `/dashboard` to port 3000.
