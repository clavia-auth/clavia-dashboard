# Architecture

The dashboard is a hexagon, like Clavia. A core with no framework in it holds the rules about
operators and the ports it reaches Clavia through. Adapters connect it to Clavia and to the browser,
and the Next.js routes drive it. Signing in, sessions and the refresh of tokens are not the
dashboard's code: they are `@clavia-auth/next` on `@clavia-auth/core`, the SDKs that were taken from it
(clavia's `docs/design/sdks.md`), and the Management API's client and types are `@clavia-auth/core/management`.

```
src/
├── core/          rules and ports: no Next.js, no fetch, no Redis
│   ├── operator.ts    the operator and what their token's scopes let them do
│   ├── endpoints.ts   the Endpoints page's addresses
│   ├── client-grants.ts which machine applications may call which APIs, as the two tabs show them
│   ├── authorization/ an API's authorization model: its types and relations, the ModelLanguage port
│   └── management/    the ManagementApi port, the errors it may raise, the contract's types by name
├── adapters/      the ports' implementations
│   ├── management-api/ ClaviaManagementApi (on @clavia-auth/core/management) and problem mapping
│   └── openfga/       OpenFgaModelLanguage (OpenFGA's syntax transformer)
├── server/        the composition root, the data access layer and the server action helpers
├── app/           routes: the primary adapters; auth/[action] mounts @clavia-auth/next's routes
└── components/    UI: clavia/ is the Clavia design system (the only one), shell/ the frame, app/ shared pieces, audit/ the log's
```

Dependencies point inwards. `core` imports only the SDKs' types. `adapters` implement `core`'s
ports. `server` wires them together, and only `server` and `app` know Next.js exists.
Everything under `server` imports `server-only`, so it cannot reach a client bundle by mistake.

## A backend for frontend

The dashboard is a confidential OAuth client, and Clavia never hands its tokens to the browser,
save one the operator asks for (below).
`@clavia-auth/next` runs the flow (`server/container.ts` configures it from the `DASHBOARD_*` and
`CLAVIA_*` settings, with `basePath` `/dashboard`):

1. `GET /auth/sign-in` begins an authorization code flow with PKCE (S256), a nonce and a state, through
   a pushed request, with the Management API as `audience`. The attempt is kept server-side for ten
   minutes, bound to the browser by a cookie. A refused sign-in lands on `/signed-out?reason=…`
   (`signInFailed`) rather than on an empty error, and the log names the reason only.
2. `GET /auth/callback` takes the attempt once, for the browser that started it, redeems the code with
   HTTP Basic and checks the ID token. It stores a session and sets an opaque, `HttpOnly`,
   `SameSite=Lax` handle. `onSignedIn` keeps the time of the sign-in in the session's `data`.
3. Each request reads the session through `signedIn()`, cached per request. The access token is
   refreshed a minute before it expires, under the session's Redis lock: concurrent requests then spend
   a rotated refresh token once, and the others read the result. A session ends after eight hours, or
   after an hour unused.
4. `POST /auth/sign-out` (same-origin only) ends the session, gives the refresh token back and sends the
   browser through Clavia's end-session endpoint to the signed-out page.
5. `POST /auth/backchannel-logout` takes Clavia's logout token when the operator's session ends
   elsewhere, checks it, accepts it once, and ends every session its `sid` or `sub` names.
6. **Step-up.** When the Management API requires more than one factor, or a passkey
   (`phishing_resistant`, the `acr` `phr`), and the operator's token came from a weaker sign-in, it answers `401` with `insufficient_user_authentication` and
   the `acr_values` to ask for (RFC 9470). The adapter turns that into a `step_up_required`
   error; `perform()` and `load()` send the browser to sign in again with those values and back
   to the page it was on. Clavia raises its session with one more factor, or a passkey made on the way,
   so the operator is not asked for their password. A session under a minute old is not sent round again: a new
   sign-in would not change the answer, so the refusal is shown.

The SDK seals session records under `DASHBOARD_SESSION_SECRET`, and Redis stores only the handle's
digest, never the handle. Its cookies are `__Host-` cookies on the whole management origin: the
Management API beside the dashboard reads bearer tokens only, and the prefix stops a sibling subdomain
from planting a cookie.

**The one exception: Your session.** _Developers → Your session_ shows the operator the access token their own
session acts with. The page renders its header and payload decoded on the server (`decodedSessionToken()`),
which are claims, not a credential; the compact token reaches the browser only when the operator clicks
_Reveal_, through a server action (`revealAccessToken()`) that reads the session again like any other, and is
forgotten on _Hide_. `sessionAccessToken()` in `server/operator.ts` is the only function that hands the token
out, and only this tool calls it. The ID token is not shown: the SDK keeps it for sign-out alone
(clavia-auth/clavia#333). _Developers → Token inspector_ reads a pasted token in the browser (`core/jwt.ts`), or
builds one there, and sends it nowhere.

## Reading and changing data

Server Components read through `signedIn()`, which returns the operator and a Management API
client bound to their access token, or redirects to sign-in. The proxy also redirects a
cookieless request before any rendering, but it only stops requests early: the data access
layer still checks every request.

- `load()` turns a missing resource into the page's 404, and an expired session into a new
  sign-in. `find()` does the same for a resource the URL names, and also treats an identifier
  Clavia refuses as malformed as a 404.
- Server actions go through `perform()`. It re-reads the operator, because the page that showed
  the form is not proof of anything. It maps Clavia's problem documents to field errors and
  messages, and names the missing scope when Clavia refuses one. Inputs are parsed with zod
  before Clavia sees them.
- After a change, `refresh()` re-renders the current route in the same round trip.
- A change Clavia refuses because its record changed meanwhile (a `PATCH` of an application or a
  sign-in method, worked out from the record as Clavia first read it: issue 256) is the adapter's
  `changed` error. `perform()` then re-reads the page in the same round trip and answers `reloaded`,
  in words naming the record (`core/changed-meanwhile.ts`). The form's draft is held by
  `useKeptDraft()`: started again from each new copy of the record and after every save that went
  through, even one the copy does not show (a client secret Clavia never gives back is then no longer
  typed, nor sent again), except after such a refusal, when
  each field the operator changed keeps what they left in it over the current copy (`keepEdits()`,
  claim by claim for custom claims), and `ChangedMeanwhileNotice` says so until they save again or
  discard. Those forms send only what changed, so a save never restates someone else's change, and
  dispatch their action by hand: a form's `action` is followed by React's reset of its fields.

What an operator sees follows their token's scopes (`Operator.can()`). A section they cannot
read is not in the navigation. An action they cannot take is hidden, or explained where its
absence would confuse. Clavia enforces the same rules: the UI only avoids offering what would
fail.

## Client grants

A machine application reaches an API with the client credentials grant, within its **client grant**
there: which of the API's permissions it may ask for (clavia's `docs/design/client-grants.md`). The
same grants are shown from both sides: an application's **APIs** tab (machine applications only) and
an API's **Machine access** tab, each pair a card with a switch and the API's permissions to tick. Reading
needs `read:client_grants`, changing them `update:client_grants`. Clavia writes them for a person
only, which the operator's token always is, and never on a system API: those cards show the
`bin/clavia clients:grant` command instead, to copy. Narrowing or removing a grant revokes the application's
tokens on that API, so either is confirmed first, the dialog saying what is revoked. Both tabs read every page of the lists they
pair (`everyPage()`, up to five hundred items), since a switch per pair needs both sides whole.

**User grants** are the same rows for applications acting for people, with the code or the device
grant (clavia's `docs/design/user-grants.md`): what each may carry on an API for a person, on top of
their roles and consent. An API's **Access for people** tab holds its policy, `user_access`: every
application (`all`, the default) or only granted ones (`granted`), and the applications to grant.
Switching is confirmed both ways: to `granted`, naming the applications acting for people there without a
grant (`losingAccess()`), whose tokens Clavia revokes; back to `all`, saying the grants stop limiting anyone; on an `all` API the grants are kept but not
read, and the rows say so, so that they can be prepared before the switch. An application's **APIs**
tab has two sections, _For people_ and _For itself_, each shown when it uses that kind of grant. The
port's `userGrants` mirrors `clientGrants` under `/user-grants`; one `ClientGrantEditor` serves both,
told the `subject`. A system API's policy and user grants show the shell commands
(`apis:user-access`, `clients:grant --for-people`), and an application that registered itself is
offered only an API that accepts such applications (`mayReach()`). A new API admits every application
(Clavia's default); the policy is chosen on its Access for people tab.

## Who reaches an API

An API's page works out who holds its permissions from what the Management API gives (`core/api-access.ts`, read by
`apis/[apiId]/data.ts` and `stake.ts`). **Roles**: Clavia lists the roles granting at least one permission on the API
(`GET /roles?resource_server=`, every page: the list is already narrowed to the API, so there is no cap), each with how
many people hold it (`user_count`); the list gives no permissions, so the Permissions tab reads each of those roles for
which values it holds there (ten at a time). A role's holders are never read to count them. **Grants**: the client and
user grants on the API, named by their applications (the first five hundred). The Permissions tab reads both while it
shows (a promise its client editor waits for only in the removal dialog), and saving a removal lists the roles, with
their holders, and the grants that lose the permission first. Deleting the API counts who loses access when its dialog
opens (`accessAtStake`, a server action, so no page pays for it): the applications that can get a token for it now
(`applicationsWithAccess()`: a machine application with a client grant; an application acting for people that the API
admits, by its user grant when it admits only granted ones), and the people holding a role on it. Clavia counts holders
per role, so someone holding two of the API's roles is in both counts: rather than read every holder to tell people
apart, the dialog says what the counts make true (`peopleThroughRoles()`), the exact number when at most one role has
holders, otherwise "between" the most any one role has and all of them added up, and why. Where the API does not
enforce roles a person's roles narrow nothing there, so the dialog says everyone signing in through those applications
loses it, without a number. A part the operator's scopes cannot read names the scope instead.

## An API's fine-grained authorization

An API's Authorization tab sets up what Clavia's design calls the administration point: the
model, the clients that speak for the API, and whether a denial says its kind. It also shows
the model's versions and the relationships in the API's store, and tries a decision. Everything
goes through the Management API with the operator's token (`read:resource_servers`,
`update:resource_servers`, `read:relationships`). The dashboard speaks for no API and never
calls the Authorization API: a client speaks for one API at most, and the dashboard signs
people in.

Operators write the model in OpenFGA's modelling language; Clavia takes its JSON form. The
conversion is OpenFGA's own syntax transformer, behind the `ModelLanguage` port, on the server
only. Its grammar refuses `map<any>`, the type a condition reads Clavia's facts through, though
the engine takes it and the transformer writes it. `OpenFgaModelLanguage` reads such a
parameter as `map<string>` and sets it back to `any` in the JSON, so a model reads back as it
was typed. The syntax is checked as the operator types (a server action, `checkModel`, so the
transformer never reaches the browser) and again before the model is sent; whether it makes sense
is the engine's to say. A problem the grammar finds is shown on the line it points at.

The editor is CodeMirror 6 (`@codemirror/state`, `view`, `commands`), loaded with `import()` by the
Model view alone, never in the console's shared bundle; until it loads, or if it cannot, a plain
textarea holds the model. It colours the model from the dashboard's own lexer (`model-syntax.ts`):
keywords, the types declared, relation names, the types a relation admits and the schema version
each get a class of their own, coloured from the design system's tokens. There is no OpenFGA
grammar package: the lexer only colours, and OpenFGA's transformer is the one that reads.

The four views (Model, Versions, Relationships, Try a decision) are one segmented choice under the
API's tabs, with whether authorization is on and the API's store beside it. Switching it off and
deleting the store each go through a `ConsequenceDialog`; deleting asks for the API's name, and is
the only call that sends `confirm=delete`. The versions and the relationships are read from the
decision engine, which pages by token and gives no total, so they have a pager of their own. A view
the engine cannot answer says why: the API has no store, the deployment names no engine, or the
engine does not answer now.

A relationship names its subject as OpenFGA writes it (`user:<id>`, `client:<id>`, `role:<id>#member`).
The Relationships view shows each person, application and role by its name, read with one request
per kind for the whole page: the lists of users, clients and roles take `ids`, each id a parameter
of its own (a client id may hold a comma), at most a hundred, and leave out an id that names nothing.
Only ids in their kind's form are sent, never the wildcard `*`, since one malformed id would have
Clavia refuse the whole read; each kind needs its own scope. A subject left unnamed, for any of
these reasons, is shown as written. Try a decision shows the version of the model the question was
asked against, which Clavia names in the answer (`context.model_id`): the model in force, read
apart, could be a version saved since.

## Rendering

Every page is rendered on demand: the dashboard shows live data to a signed-in operator, so
there is nothing to prerender. Navigation stays fast thanks to the console's `loading.tsx`
skeleton, shown at once on every navigation, Suspense boundaries around independent reads (the overview's figures stream in one by
one), optimistic toggles, and transitions around searches and filters.

**Cache Components and partial prerendering are off.** The Content Security Policy is strict and
nonce-based: `script-src 'nonce-…' 'strict-dynamic'`, with no `'unsafe-inline'`. The proxy makes a
fresh nonce for each request, and a prerendered shell cannot carry one. The dashboard chooses the
strict policy over the static shell. An admin console is a valuable target for script injection,
and every one of its pages is personal and dynamic anyway.

The policy's `form-action` names Clavia's origin as well as the dashboard's. Chromium checks
`form-action` against every hop of a form's redirect chain, and signing out redirects to Clavia.

## Behind Clavia's Caddy

Clavia's Caddy serves the dashboard at `/dashboard` on the management host, next to the API, so
the dashboard's calls to the API and the browser's requests share an origin. Caddy keeps the
`Host` header: Next.js checks server actions against CSRF by comparing `Origin` with `Host`.
`DASHBOARD_URL` is the public address: the SDK's redirects and the callback's address come from it
rather than from the forwarded request line.

## The contract

The Management API's request and response types and its list of scopes come from
`@clavia-auth/core/management`, generated there from the document of the Clavia release it states. A build
needs neither Clavia nor a generator, and moving to a newer core shows, at `npm run typecheck`, what changed
in the API. `ClaviaManagementApi` calls that client with the operator's own access token, so they see only
what their roles allow.
