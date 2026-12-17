# Changelog

All notable changes to Clavia Dashboard are written here, for the people who run it. The format
follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and the dashboard follows
[Semantic Versioning](https://semver.org/spec/v2.0.0.html), at the same version as
[Clavia](https://github.com/clavia-auth/clavia).

## [Unreleased]

## [0.22.0] - 2026-12-17

**Organizations, branding and domains.** The dashboard now manages what Clavia 0.19 to 0.21 added: a tenant's
organizations and their members, organizations on people and applications, the look of the sign-in pages (the
tenant's and each organization's, and a stylesheet of the tenant's own), custom domains, and where a tenant's keys are
kept. Released beside Clavia 0.22.0, which changes nothing but its number. It needs Clavia 0.21 or later.

### Added

- **Custom domains** (#273): a page per tenant listing its custom domains (Clavia 0.21), with Add custom domain. A
  domain's page names the records its zone needs, each copyable (the `TXT` record that proves it, and the `CNAME` to
  the server's edge), and Verify asks Clavia to look for the record now. While a verified domain's record is missing,
  it says for how long and the day it stops serving; a lapsed one says how to bring it back. Deleting one asks for the
  domain to be typed. Needs `read:custom_domains`, `create:custom_domains` (adding, verifying) and
  `delete:custom_domains`.
- **Organizations** (#275): a page per tenant listing its organizations (Clavia 0.19), searched by name, with Create
  organization. An organization's page edits its name, display name and metadata, and deletes it with its name typed;
  its Members tab adds people found by address, several at once, and removes them; a member's page gives and takes
  their roles within the organization, which count only when a request names it. Needs `read:organizations`,
  `create:organizations`, `update:organizations` and `delete:organizations`; adding members `read:users` too, and a
  member's roles `read:roles` and `update:roles`.
- **Organizations on people and applications** (#276): a person's page has an Organizations tab (those they belong to,
  each with their roles in it), and its Roles tab shows what they may do everywhere or within one of their
  organizations. An application's Settings say whether its requests name an organization (`organization_usage`:
  never, when one is named, always); narrowing it asks first, saying which requests it refuses.
- **A tenant's keys at the provider** (#274): on a tenant's page, in the system tenant's dashboard, where each kind of
  its keys is kept (signing, encryption, the SAML pair) and the references of those at the instance's key management
  service (Clavia 0.21). Name at the provider… and Change… take the active key, an optional next one and the retired
  ones; a reference the provider refuses is said at its field. Moving a kind there the first time asks for it to be
  acknowledged: there is no way back. A kind whose backend is Clavia's database here is said so, not offered. Needs
  `read:tenants`, `update:tenants` to change, and `read:signing_keys` to know which backends are at a provider.
- **Branding** (#277): a page per tenant for the look of its sign-in pages (Clavia 0.20), in the Sign-in pages group.
  Look: a display name above the heading, a colour, a page background for each colour scheme (its contrast with the
  pages' text said as it is typed, Clavia refusing under 4.5:1) and a logo, beside the sign-in card in both schemes.
  Stylesheet: the tenant's own, in the code editor, each fault Clavia refuses listed with its line and marked on it
  (#286), and shown as Clavia keeps it once saved. Needs `read:branding`, and `update:branding` to change it.
- **An organization's branding** (#278): an organization's page has a Branding tab: its colour, a page background for
  each colour scheme and its logo, worn by the pages of a request naming it, each left empty falling back to the
  application's look or the tenant's, which the form shows; its name above the heading is its display name. Needs
  `read:branding`, and `update:branding` to change it.

### Changed

- **Needs Clavia 0.21.** The dashboard is built on `@clavia-auth/core` 0.21.1, generated from Clavia 0.21's Management
  API, and asks for every scope it lists when an operator signs in. Run `bin/clavia management-api:register` in each
  tenant after upgrading Clavia, or the sign-in is refused (`invalid_scope`).
- The audit log knows the events of organizations, branding and custom domains, under kinds of their own, and offers
  them to webhooks. `tenant.updated` reads "Tenant changed", since it also records a tenant's keys.

## [0.21.0] - 2026-12-17

Released beside Clavia 0.21.0, which brings tenants' custom domains and their keys at a key management service. The
dashboard does not manage them yet: this release changes nothing but its number, so the deployment kits name a
dashboard of Clavia's minor version. Upgrading is deploying the new image; it works with Clavia 0.20 and 0.21 alike.

## [0.20.0] - 2026-12-17

Released beside Clavia 0.20.0, which brings tenants' and organisations' branding. The dashboard does not manage it
yet: this release changes nothing but its number, so the deployment kits name a dashboard of Clavia's minor version.
Upgrading is deploying the new image; it works with Clavia 0.19 and 0.20 alike.

## [0.19.0] - 2026-12-17

Released beside Clavia 0.19.0, which brings organisations within a tenant. The dashboard does not manage them yet:
this release changes nothing but its number, so the deployment kits name a dashboard of Clavia's minor version.
Upgrading is deploying the new image; it works with Clavia 0.18 and 0.19 alike.

## [0.18.0] - 2026-12-17

**Every tenant of Clavia, from one dashboard.** The dashboard serves each tenant on that tenant's own management
host, signing its operators in with that tenant's issuer and a client Clavia registers there, authenticated by the
dashboard's key. The system tenant's operators also get a Tenants page. Needs Clavia 0.18, released with it; there
is no dashboard 0.17.

**Upgrading from 0.16**: nothing is required: with its settings as they are, the dashboard serves the system tenant
as before. To serve every tenant, give it a key and register it with Clavia:

1. Make a key and set `DASHBOARD_CLIENT_KEY` (the README says how).
2. At Clavia, set `CLAVIA_DASHBOARD_JWKS_URI` to `{DASHBOARD_URL}/.well-known/jwks.json` and run
   `bin/clavia dashboard:register` (Clavia's `docs/PRODUCTION.md` §7).
3. When ready, `bin/clavia dashboard:register --include-system` at Clavia, then `CLAVIA_CLIENT_ID=clavia-dashboard`
   here and no `CLAVIA_CLIENT_SECRET`. The secret is accepted for the system tenant for one minor version.

### Added

- **Tenants** (#266), for the system tenant's operators (`read:tenants`, which its Management API alone holds): the
  list, creating one (its bootstrap client's secret shown once, with where to use it and how the administrator's
  invitation went), renaming one, and deleting one with its slug typed, never the system tenant. The audit log names
  the tenant events and links a tenant to its page, and webhooks may hear them.
- **Every tenant on its own host** (#267): with `DASHBOARD_CLIENT_KEY`, the dashboard serves each tenant of Clavia on
  `management.{slug}.{domain}/dashboard`, signing its operators in with that tenant's issuer and its `clavia-dashboard`
  client, authenticated by the key (`private_key_jwt`); every page names that tenant's issuer, Management API and
  client. The key's public half is at `/dashboard/.well-known/jwks.json`, for Clavia's `CLAVIA_DASHBOARD_JWKS_URI`. A
  session is its host's alone, and a host that stands for no tenant is `404`. Needs Clavia 0.18.

### Changed

- **`CLAVIA_CLIENT_SECRET` is optional**: the system tenant's client keeps it until Clavia moves that client to the key
  (`dashboard:register --include-system`), for one minor version; without it, the key signs in there too.
- **`@clavia-auth/core` 0.20.1 and `@clavia-auth/next` 0.18.1**, which sign in by key and with the issuer of each
  request's host.

## [0.16.0] - 2026-12-15

What Clavia 0.16 says, in place of the dashboard's workarounds: who loses an API and how many hold each role, how
clients may register, when a key retires and what revoking it takes, whether passwords are screened, which model
answered a decision, the people behind a relationship in one request, and the overview's second-factor share and new
accounts. A change saved over someone else's now shows the record as it is, the operator's edits kept on top.
**Upgrading from 0.15.2**: this release needs **Clavia 0.16.0**, whose Management API it reads (the registration
policy, a revocation's preview, the password screening, the roles on an API); run Clavia 0.16.0 first. Clavia
0.16.0's deploy kits already name this release.

### Added

- **The overview's two missing figures** (#258), from Clavia 0.16 (clavia-auth/clavia#449): under the sign-ins of the
  last 24 hours, the share completed with a second factor ("71% with a second factor", or "No sign-ins in the last 24
  hours" when there were none); under the people, how many joined this week, the week starting on Monday at midnight
  UTC, as the sign-in chart cuts its days. Each is a count of one request, beside the overview's others. Against an
  older Clavia, which refuses the filters, or for an operator whose roles do not grant `read:audit_events` or
  `read:users`, they are left out as before.

### Changed

- **A change made over someone else's** (#256): since Clavia 0.15 (clavia-auth/clavia#472), Clavia refuses to save an
  application's or a sign-in method's change over one committed meanwhile, by another operator or by a self-registered
  application itself. The form that sent it (an application's Settings, Branding, Claims and Signed requests, a sign-in
  method's Settings) now reads the record again and shows it as it is, with the operator's changes kept on top and a
  notice saying so, for them to review and save again. Every one of those forms sends only what the operator changed,
  so a save never restates a setting someone else just changed. Switching a sign-in method on or off says so too.
- **The facts Clavia 0.16 gives, in place of the dashboard's workarounds** (#214), with `@clavia-auth/core` 0.18 and
  `@clavia-auth/next` 0.16, generated from Clavia 0.16.0 (clavia-auth/clavia#431), which this release needs:
  - **Who loses an API**: Delete API… and removing a permission read the roles Clavia lists on the API, each with how
    many people hold it, instead of every role (up to 500) and each one's holders. Nothing is capped any more, so no
    count is "at least". Clavia counts holders per role, and someone holding two of the API's roles is in both counts,
    so where several roles have holders the dialog gives the people as a range ("between 120 and 148 people") and
    says why. The roles list gains a Holders column, and a role's page counts its holders from the role itself.
  - **Self-registration** says how the server is set (off, token or open) and how long it keeps unused registrations,
    as Clavia reports them, instead of guessing from discovery and stating the defaults; the access tokens filter by
    state.
  - **Keys**: Rotate… says until when the active key stays published, as a date; Revoke… and A key may be exposed…
    say how many live access tokens the revocation takes ("12 tokens, and about 1,900 older ones"), counted by Clavia
    when the dialog opens.
  - **The overview** checks whether breached passwords are refused, with `read:connections`, and recommends turning
    `CLAVIA_BREACHED_PASSWORD_CHECK` on where it is off.
- **An API's Authorization tab, from what Clavia 0.16 says** (#249, clavia-auth/clavia#453): Try a decision shows the
  version of the model the decision was asked against, as Clavia names it in the answer, under "Model version"; it no
  longer reads the model in force apart, which could be a version saved since. Relationships names the people,
  applications and roles of a page with one request per kind (`ids`, at most a hundred), instead of one per subject. A
  subject Clavia does not know, whose id is not in its kind's form, or whose kind the operator's roles do not let them
  read, is shown by its id, as before.

### Fixed

- **Long identifiers in a dialog sit under their names** (#262): a signing key's certificate shows its key ID and
  fingerprints each across the dialog's width, its copy button at its end, where they were squeezed beside their names
  and broken over up to four lines; the registration and provisioning token dialogs show their URL the same way.

## [0.15.2] - 2026-12-15

Since when a webhook is off, where Clavia 0.15 says. It works with Clavia 0.14 too, where it reads as 0.15.1 did.
**Upgrading from 0.15.1**: nothing to do.

### Changed

- **Since when a webhook is off** (#253): one an operator switched off reads "Off for 2 days" on its page, and the
  overview's check for one Clavia switched off says how long ago, where Clavia 0.15 says when (`disabled_at`).
  Otherwise, and against an older Clavia, they read as before.

## [0.15.1] - 2026-12-15

A webhook switched on, and the day Clavia switched one off, from Clavia 0.15.0. It works with Clavia 0.14 too, where
it reads as 0.15.0 did. **Upgrading from 0.15.0**: nothing to do.

### Changed

- **A webhook switched on, and when Clavia switched one off** (#236), with `@clavia-auth/core` 0.17 and
  `@clavia-auth/next` 0.15, generated from Clavia 0.15.0. The audit log and a webhook's Activity name `webhook.enabled`
  ("Webhook switched on", "Switched on"), and the notice on a webhook Clavia switched off says on which day
  (`disabled_at`). Against an older Clavia, which says neither, the dashboard reads as before. Nothing to do on
  upgrading.

## [0.15.0] - 2026-12-15

**Every page on the Clavia design system.** The APIs, their authorization (a model editor with OpenFGA highlighting),
keys, self-registration, the audit log, webhooks, the overview and the developer pages are rebuilt like the sections
before them, and shadcn and Tailwind are gone: the dashboard ships a third of the CSS it did. For Clavia 0.15.0,
released beside it; it works with Clavia 0.14 too.

**Upgrading from 0.14**: nothing to do. No new scope, no new setting. Pages that moved keep their old addresses as
permanent redirects: `/signing-keys` is `/keys`, `/initial-access-tokens` is `/self-registration`, `/tools/jwt` is
`/tools/token-inspector`, and `/tools/authorization-request` is `/tools/try-sign-in`.

### Changed

- **The whole dashboard on the Clavia design system, and nothing else** (#160). The last pieces of the previous
  components went: a page loading shows the head and card it will fill, a list loading shows its rows, and a time's exact
  instant is its hover title. shadcn, Radix and Tailwind are no longer part of the dashboard, nor the Geist typeface: it
  ships a third of the CSS it did (50 KB, from 158 KB) and 6% less JavaScript. Nothing to do on upgrading: no new scope, no new
  setting.
- **An API's authorization, on the Clavia design system** (#156). Its four views (Model, Versions, Relationships, Try a
  decision) are one segmented choice under the API's tabs, with On or Off and the API's store beside them. The model is
  written in an editor with line numbers and OpenFGA's language coloured (keywords, types, relations, the types a
  relation admits and the schema version each their own colour); it is checked as you type, and a refused model shows
  its error on the line it points at. **Save and put in force** writes a new version. **Switch off…** says every decision
  is then refused; **Delete the store…** cannot be undone and asks for the API's name. **Versions** opens each version's
  model; **Relationships** names the people and roles a relationship names; **Try a decision** gives the answer as a
  notice, with the kind of denial and the model in force when asked. Nothing to do on upgrading: no new scope,
  no new setting.
- **An id nobody named reads as an id in every list** (#240): where the operator may not read a person's or an
  application's name, the overview and the role, API, webhook and sign-in method activities show the start of its id
  in monospace, as the audit log does, instead of as if it were a name.
- **The overview and the developer pages, on the Clavia design system** (#159). The **overview** opens with the
  security posture: what needs attention (a provisioning token close to expiring, a failing webhook, the signing keys'
  rotation), each with its one action, and every check on demand, including whether operators must sign in with a
  second factor and whether every application uses PKCE. Then the figures, each a link to the page that lists what it
  counts, with the same period: **Refused sign-ins · 24 h** now opens the audit log on the last 24 hours. Then the week's
  sign-ins, why sign-ins were refused, and what changed recently. An operator without `read:audit_events` now sees what
  their other scopes allow, and is told which scope would show the rest. **Endpoints** starts with the issuer. The
  **Token inspector** (`/tools/token-inspector`) reads a token or builds one; **Try a sign-in** (`/tools/try-sign-in`)
  builds the request, opens it and redeems the code; **Your session** shows the token only when asked, after saying what
  anyone holding it can do. The old addresses, `/tools/jwt` and `/tools/authorization-request`, lead to the new ones.
  Nothing to do on upgrading: no new scope, no new setting.
- **APIs, on the Clavia design system** (#155): the list ("also called resource servers in OAuth"), with each API's
  audience, permissions and facts; creating one in a dialog (name, audience, roles, token format), which leads to its
  permissions. An API's header names its audience, Roles enforced, its token format and whom it admits, and **Delete
  API…** moves to its More menu: the name must be typed, and the dialog says how many applications and people lose
  access. **Settings** saves through one change bar, which says what the API must do after a token format change; going
  back to opaque tokens, enforcing roles, refusing unvetted applications or asking a stronger sign-in asks first.
  **Permissions**: removing one lists the roles and grants that lose it before anything is saved. **Machine access**
  and **Access for people** (was Machine applications and User access): one card per application; switching between
  every application and only granted ones is confirmed both ways, saying what happens. **Claims** is the same table as
  an application's, and a new **Activity** tab lists the API's own events. Nothing to do on upgrading: no new scope, no
  new setting.
- **Keys and Self-registration on the Clavia design system** (#157). **Keys** is one page at `/keys` with three tabs,
  Signing keys, Encryption keys and SAML keys, each with its count. The Signing keys tab opens with a posture line
  ("The next key has been published for 31 days", or what to do when there is no next key or it is under an hour old),
  then each key's state, what it does and when it leaves the key set, with its certificate or, for a retired key,
  **Revoke…**. **Rotate…** and **A key may be exposed…** (rotate and revoke, with "revoke" typed) are in the head, and
  every rotation says first what happens, what stops and what keeps working. The empty states now say what the server
  does: a signing key is made by `bin/clavia keys:generate`, never on first use, and issuing without one is an error.
  **Self-registration** (`/self-registration`) says how registration is open: the registration endpoint Clavia
  publishes, or that it publishes none because registration is off, who may register, how many unvetted applications
  registered, and how `CLAVIA_CLIENT_REGISTRATION` sets it. Its access tokens show their ID, state, registrations used
  and expiry; **Issue access token…** shows the new token once, with the registration endpoint to give the partner,
  and revoking one asks for its description. The old addresses, `/signing-keys` and `/initial-access-tokens`, lead to
  the new ones. Nothing to do on upgrading: no new scope, no new setting.
- **Audit log and webhooks on the Clavia design system** (#158). The **audit log** filters by kind of event
  (Sign-ins, Refusals, Tokens issued, Consents, Changes to people, to applications, to settings, Keys) or by one event
  type, by outcome and by period; a filter another page sets (the thing an event is about, the person, the
  application) shows as a chip you can remove. Its columns are When, Event, Who, To what and From, and each event
  opens whole: its type, outcome, who acted and through which application, from which address and browser, its
  details and ID, and links to everything about the same thing, person or application. Filtering on an encryption or
  SAML key, an initial access token, a provisioning token or a webhook now works: those filters were shown and
  ignored. **Export CSV** downloads every event the filters match, up to 10,000; past that the button says to narrow
  the period or the filters. A **webhook** now has a notice while its deliveries fail (for how long, what the receiver
  answers, and the day Clavia switches it off), and tabs Settings, Deliveries and a new Activity. Its actions move to
  More: **Send a test event**, **Rotate the signing secret…** (which says both secrets sign for 24 hours, then shows
  the new one once), **Switch off…** and **Delete webhook…**, whose name must be typed. Nothing to do on upgrading: no
  new scope, no new setting.
- **Who acted reads the same in every list** (#223). The audit log, the overview and the activity of a role, an API, a
  webhook, a sign-in method, a user and an application now name each kind of actor alike. Someone not signed in (a
  refused sign-in) was "Anonymous" in the audit log and "Nobody signed in" in the overview; a person the trail names
  no id for was "An operator" there, though a sign-in's actor is the person signing in, and is now "A person"; a
  person or an application whose name the operator may not read is the start of its id everywhere, as the audit log
  showed it and filters on it (the overview said "An operator", a sign-in method's activity the whole id). The
  overview and the role, API and webhook activities now name an application by its name, where they said "An
  application". A directory is "A directory", and Clavia stays "Clavia".

### Fixed

- **The keyboard focus ring is the design system's everywhere** (#246): since shadcn left, an element no design-system
  style covers (a link in a sentence, a disclosure) showed the browser's own ring; it now shows the same ring as every
  button and field.
- **An API's authorization views all show on a phone, and "No store yet" is said once** (#243): under 480 px the four
  views (Model, Versions, Relationships, Try a decision) take two rows of two instead of scrolling out of sight, and
  without a store the line beside them says Off and leaves the explanation to the view.
- **A secret shown once is readable on a phone** (#231): its box shared the row with **Show** and **Copy** and was left
  about 134 px, four lines for a 43-character secret; it now takes the row when the dialog is that narrow, the two
  buttons under it, and keeps them beside it on a wider screen.
- **A webhook an operator switched off no longer reads as Clavia's doing** (#235). Since Clavia records an operator's
  switch-off as `webhook.disabled` (`reason: operator`), as it does its own after five days of failures, the webhook's
  Activity told both as "Switched off by Clavia"; an operator's now reads "Switched off", by them.
- **An empty list no longer repeats its page's action** (#212): on APIs, Roles and Self-registration, the empty list
  said what to do with a second **Create API**, **Create role** or **Issue access token…** under the page's own; it
  now says what to do, and the page's head holds the one button.
- **A secret never ends a line on a hyphen** (#213). A secret shown once (a client secret, an initial access token, a
  provisioning token, a webhook's signing secret) and an ID with its copy button (a key ID, a client ID) break at any
  character, evenly, and keep each hyphen with the character after it: a browser preferred to break after one, which
  reads as hyphenation, so someone copying by hand could leave it out. The copy button is unchanged.
- **What Clavia did on its own is said to be Clavia's** (#220). An event with no one behind it, a `bin/clavia` command
  or something the server did itself (revoking a family after a replayed code, switching off a failing webhook), read
  "Clavia's console" in the overview, the role and API activity and the audit log, as if an operator had done it in
  the dashboard. It is now "Clavia" there (the audit log adds "From the shell, or on its own") and in a sign-in
  method's activity (was "The system"), and "By Clavia" in a user's and an application's (was "By the console").

## [0.14.2] - 2026-12-14

How an account outside a password pool signs in, on its Profile tab. Nothing to do on upgrading: no new scope, no new
setting. For Clavia 0.14.0, and works with Clavia 0.13.

### Added

- **A Sign-in card for an account outside a password pool** (#206), on its Profile tab, where a pool account has its
  Password card: how the person gets in, through their sign-in method ("Grace signs in through Google") or with a code
  or link emailed to them, with a passkey or an authenticator app beside it; the sign-in method and its kind; and the
  last sign-in while a session is open. Since 0.14.0 such an account had no card, so the tab said nothing of it.

## [0.14.1] - 2026-12-14

When a password was set, on a user's Password card, from Clavia 0.14.0. Nothing to do on upgrading: no new scope, no
new setting. For Clavia 0.14.0; with Clavia 0.13 the card says "Set" without a date, as before.

### Added

- **When a password was set** (#201), on a user's Password card: "Set 3 weeks ago", the exact time on hover, from
  Clavia 0.14.0's `password_changed_at`. When Clavia does not know (a password set before 0.14.0 whose audit trail did
  not say), the card says only "Set".

### Changed

- **`@clavia-auth/core` 0.16 and `@clavia-auth/next` 0.14**, generated from and tested against Clavia 0.14.0. The audit
  log's words for an encryption key's events now come from the contract, which names them, rather than from the
  dashboard's own list.

## [0.14.0] - 2026-12-14

**The dashboard on the Clavia design system.** The console's frame, Find anything, and every section people use most
are rebuilt: users and their tabs, applications and their tabs, sign-in methods and roles. Each change that could
break something live is confirmed first, and says what it would stop. For Clavia 0.14.0, released beside it; it
works with Clavia 0.13 too.

**Upgrading from 0.13**: nothing to do. No new scope. One new setting, optional: `DASHBOARD_ENVIRONMENT`, what
operators call the deployment, shown in the top bar (unset, "Development" on a test host and "Production"
otherwise).

### Added

- **The Clavia design system** (#145): its tokens, light and dark, its fifteen components and the Inter and
  JetBrains Mono typefaces, self-hosted, ready for the sections to be rebuilt on them (clavia-auth/clavia#406).
  Nothing an operator sees changes yet.
- **`DASHBOARD_ENVIRONMENT`**, optional: what operators call the deployment ("Production"), in the top bar.

### Changed

- **Closing a confirmation the address asked for** (#197), from the finder or the Password card (`?do=…`), no longer
  asks the server for the page again: the address loses `do` in place, without a new history entry or a scroll. The
  other parameters and the fragment of the address are kept, opening one as closing one.
- **An application's Sign-in methods tab** (#184) is called so, as its page, the navigation and the section are; it
  read Connections. Its address is unchanged.
- **The file inputs on the design system** (#184): the Branding tab's logo and a new SAML method's metadata document
  are chosen with a button ("Choose a logo…", "Upload the document…") beside the name of the file chosen, instead of
  the browser's own "Choose File". The browser's file input is still there, out of sight, for the keyboard and screen
  readers. The design system gains `FilePicker`.
- **A user's Profile tab in two columns** (#177), as designed: the profile on the left, the password above the
  application metadata on the right, one column on a phone. The design system gains `.cl-columns` and `.cl-stack`.
- **A user's Password card** (#179), as designed: it says how the person signs in (a password, a passkey, an
  authenticator app), whether they have a password and, while a session is open, their last sign-in and how. Its foot
  offers **Send a password reset link…** (the More menu's dialog; an invitation without a password) and **Set a new
  password…**, a dialog holding the field the card used to. Operators without `update:users` now see the card's
  facts, without the actions; when a password was set is not in the Management API, so the card does not say it.

- **The deployment is always named** in the top bar, left of its host (#167): `DASHBOARD_ENVIRONMENT` when set;
  otherwise **Development** on a host reserved for testing (`.test`, `localhost`, `.example`, `.invalid`) and
  **Production** anywhere else, the cautious reading. The navigation shows the brand alone, without the host.
- **A password of up to 256 characters** (#169), when creating a user or setting a user's password, as Clavia takes
  it; it was 72. Characters are counted as Clavia counts them, so a passphrase with emoji is not cut short.

- **The console's frame** (#146), on the Clavia design system:
  - **The navigation** in four groups, People, Apps & APIs, Security and Developers, its sections renamed after what
    an operator looks for: **Sign-in methods** (connections), **Self-registration** (initial access tokens),
    **Keys** (signing, encryption and SAML keys), **Token inspector**, **Try a sign-in** and **Your session**. A
    section with something needing attention says how many: webhooks failing, no next signing key.
  - **The top bar** names the deployment beside the issuer's host, and says how long the session has left.
  - **The operator's card**, at the bottom of the navigation: how they signed in ("Signed in with a passkey"), the
    theme, and **Sign out** in sight.
  - **On a phone**, the navigation is a bar whose sections open behind **Menu**.
  - **No access, not found, an error and signed out** say what happened in two sentences, and the way on.
- **Find anything** (#147), ⌘K or Ctrl+K: one field finds people by their address, applications by name or client
  ID, APIs by name or audience, roles and pages, each kind only where the operator's roles reach. A person or an
  application comes with the actions the operator may take on it, such as sending a password reset link or rotating
  a client secret; each opens its confirmation on the item's page, and nothing is done from the finder.
- **A user's page** (#149): their address, state, second factor and sign-in method at the top; the account's
  actions in **More**, the destructive ones last, each confirmation saying what stops and what keeps working, and
  deleting asking for the address to be typed; the tabs in one order, **Linked accounts** for what was
  "Identities". On **Profile**, the address carries its **Confirmed** switch, with an ⓘ saying what it means; the
  picture's address shows the picture, square; and the **application metadata** is edited as key and value fields,
  or as JSON, a nested value kept whole.
- **Users** (#148), on the Clavia design system: each person's sign-in method, status (**Active**, **Deactivated**,
  **Address unconfirmed**), second factor and when they joined; the search names what it reads (addresses), and a
  search that finds nobody says what was searched, with the way back. **Create user** invites by default: the account
  is made without a password and mailed the link to choose one (which needs `create:user_tickets`), or the operator
  sets a password now. When the mail cannot be sent, the dialog says the account was made and that no link is on its
  way.
- **A user's tabs** (#150), on the Clavia design system, each one card and its table, and each action through a
  confirmation saying what it does: **Roles** (the roles held, each opening the role, and what they grant with its
  API); **Sessions** (how each began, as badges, its applications and when it ends at the latest; **End…** per
  session, and **End every session…**, which keeps the tokens already issued); **Applications** (what was allowed,
  third-party ones marked, **Withdraw…**); **Passkeys** (synced or this device only, last used, **Remove…**), and
  beside them the authenticator app with **Reset two-factor…**, in place of a text that sent operators to a menu;
  **Linked accounts** (**Unlink…**); **Activity** (what happened in a sentence, from where, and the audit log
  filtered on the person). Where the operator's roles do not allow an action, the tab names the scope it needs.
- **Sign-in methods** (#152), on the Clavia design system:
  - **The list**: each method's kind, its state in one word (**On**, **Off**, or **Needs setup** when it is switched
    on but cannot work yet, in place of "Not configured" and "On, but cannot work yet"), and how many applications
    offer it; a search by name and a filter by kind. Nothing is switched from the list any more.
  - **A method's page**, in tabs: **Settings** (and the applications that offer it), **Identity provider** for SAML
    (what to give the provider, what its metadata said, each certificate's expiry, flagged within 30 days),
    **Provisioning** and **Activity**. **More** holds **Refresh the provider's metadata**, **Switch off…**, which names
    the applications that stop offering it and what keeps working, **Switch on…**, and **Delete sign-in method…**,
    which asks for the name to be typed.
  - **Provisioning** warns when an active token expires within 30 days, with **Issue a new token…**; a token is shown
    once, masked until asked, with the SCIM base URL and its expiry, and the dialog closes once the operator says it
    is stored. Revoking a token asks for its description to be typed.
- **An application's tabs** (#154), on the Clavia design system, each change that breaks something live confirmed
  first, saying what stops and what keeps working:
  - **Sign-in methods**: one switch per method, with its kind and its state (**Needs setup** for one switched on that
    cannot work yet); no longer offering one, or offering none, is confirmed.
  - **APIs**: **For people** and **For itself**, one card per API with its permissions and whether the API reads the
    grant; a system API is granted from the shell only, and its card gives the `bin/clavia clients:grant` command to
    copy. The same card on an API's applications tabs; saving fewer scopes or removing access is confirmed.
  - **Claims**: a table of the custom claims, each added or changed in a dialog, and a preview from a real person's
    account; taking a claim out is confirmed.
  - **Branding**: the colour, with the text Clavia puts on it and its contrast, and the logo, saved together, beside a
    likeness of the sign-in card wearing them; an application nobody checked is told it shows none of it.
  - **Signed requests**, for what was **Keys**, apart from the server's own keys: its public keys, registered or at a
    URL, and what Clavia requires and accepts, signed and encrypted, in one card. The words say the application signs
    and Clavia verifies. The old address leads there.
  - **Activity**: the tokens it was issued, what people allowed it and the changes made to it, each in a sentence,
    with the audit log filtered on it.
  - **Adding one** is a page, the kind first (password pool, OpenID Connect, SAML), then its fields, the SAML provider
    preset filling the attribute names. A method cannot be called `new`, the name of that page.
- **Roles** (#151), on the Clavia design system: the list notes a role a directory may grant, and searches names and
  descriptions. A role's page names it, its ID and what it is for, with **Delete role…** in **More**, which says what
  its holders lose and asks for the name to be typed; then **Settings**, **Permissions**, **Holders** (with how many)
  and **Activity**. **Permissions** shows one card per API, its audience and whether it enforces roles, and saves
  through the change bar, which says what the role's holders get or lose in their next token; taking permissions
  from people who hold the role is confirmed first, naming them. A role a directory may grant says why it cannot hold
  a Management API permission. **Create role** asks a name and a description, then leads to the permissions.
- **Applications** (#153), on the Clavia design system:
  - **The list**: each application's kind and its facts, **Confidential** or **Public**, **First-party** or
    **Third-party**, and **Unvetted**, one word for an application that registered itself with no access token (it was
    "Unvetted", "Registered itself" and "Does not accept it"); **What the facts mean** under the table, one line each.
    The **Origin** filter keeps the applications that registered themselves, with an access token or unvetted. There
    is no filter by kind: Clavia's list does not filter by it.
  - **Creating an application** is a page, `/applications/new`: the kind first, then the details. **Yours
    (first-party)** says it is fixed once created; the page no longer says every setting can be changed afterwards. A
    confidential application's secret is shown once, masked until asked, and closes only once you say it is stored.
  - **An application's page**: its kind, client ID, facts, and **PKCE required** and **DPoP required** when they are;
    **Try a sign-in**, which opens the tool with the application chosen; **More** with **Rotate the client secret…**,
    whose confirmation says the old secret stops at once, then the new one shown once, and **Delete application…**,
    which asks for the client ID to be typed.
  - **Settings** in four cards, **Basics**, **Grants** (a grant the application cannot hold says why), **Security** and
    **Sign-out**, saved as a whole through one change bar that counts the changes and says what saving does. Turning
    on **Require DPoP** or **Require PAR (Pushed Authorization Requests)**, or raising the sign-in strength, asks first,
    saying what stops working for an application already live and what keeps working; any other change, turning them
    off or lowering the strength included, saves at once (#185).
    Without `update:clients` the tab says it is read only and names the scope.

### Fixed

- **Saving a user's application metadata says so again** (#183). The form started again from what Clavia holds in the
  same render as the save's outcome, which it forgot: no toast said the metadata was saved. Only its fields start
  again now. The other forms that start again from what they save (the claims, an application's sign-in methods, who
  may act for people on an API, and the grant editors) kept their confirmation, and the end-to-end suite now waits
  for each. The other forms do not depend on when React renders a save's outcome any more either (#191): none is
  remounted by what it saves, and each starts its draft again from what Clavia holds when that changes.
- **A chosen logo shows in the Branding tab's preview** (#189). The preview was a `blob:` URL, which the console's
  Content-Security-Policy refuses, so the image stayed broken until the logo was saved. It is read as a `data:` URL
  now, which the policy allows.
- **Find anything stays in reach on a phone** (#86): below 900 px it is an icon beside Menu, named "Find anything",
  instead of a row hidden behind Menu. A long deployment name or host in the top bar wraps instead of spilling out of
  its badge. No console page scrolls sideways at 390 px, which the end-to-end suite now checks.
- **The audit log no longer breaks on an event type it does not know** (#195). Clavia 0.13 records
  `encryption_key.created` and `encryption_key.rotated`, which the dashboard had no words for: a page of the audit log
  holding one said "This page could not be loaded". They read **Encryption key created** and **Encryption key
  rotated** now, under Encryption keys in the filter and the webhooks' event picker, and their target is named. A type
  the dashboard still does not know, one a newer Clavia records, is shown under its own name with a neutral mark, in
  the audit log, every Activity tab and a webhook's deliveries, and a target of a kind it does not know by its own
  name, linking nowhere.
- **A password link only for an account in a password pool** (#196). The Password card, the user's More menu and Find
  anything offered **Send a password reset link…** (or an invitation) to accounts of a social, OpenID Connect or SAML
  connection, and the More menu to the email one's too, though Clavia sends it to an account in a pool only. They are
  offered now only where the account's connection is a pool, read from the sign-in methods. An account in another
  connection has no Password card, as the email connection's had none: its password would never be asked for, since
  Clavia signs people in with a password in its pools alone. An operator whose roles do not grant `read:connections`
  is still offered the link, but on the email connection's accounts, and Clavia's refusal answers.

## [0.13.1] - 2026-12-13

Clavia 0.13.0's encrypted authorization requests: its encryption keys, and what an application encrypts its requests
with. Nothing to do on upgrading: no new scope (the encryption keys need `read:signing_keys` and
`create:signing_keys`, as the signing keys do), no new setting. For Clavia 0.13.0.

### Added

- **Encrypted requests** (#142), for Clavia 0.13.0's encrypted authorization requests (RFC 9101 §6.1):
  - **Encryption keys**, a section of the signing keys page: the keys applications encrypt their requests to, each
    with its state and until when a retired one still decrypts; **Rotate encryption key**, apart from the signing keys;
    and **Prepare next encryption key** when there is none. When there are none it says how to make the first, and
    when a KMS holds them it says so.
  - **Encrypted requests** on an application's **Keys** tab: what it encrypts with, any way Clavia accepts or
    `RSA-OAEP-256` and one content encryption, offered only beside an algorithm, its default `A128CBC-HS256` said.

### Changed

- **`@clavia-auth/core` 0.15 and `@clavia-auth/next` 0.13**, generated from and tested against Clavia 0.13.0.

## [0.13.0] - 2026-12-13

Released beside Clavia 0.13.0, at its number, with the **Keys** tab for signed authorization requests. Nothing to do
on upgrading: no new scope, no new setting. Clavia 0.13.0's encrypted requests (its encryption keys, and what an
application declares it encrypts with) are not shown yet; they come once `@clavia-auth/core` is generated from it.

### Added

- **Application keys** (#137), for Clavia 0.12.0's signed authorization requests (RFC 9101). An application of the code
  flow has a **Keys** tab: its public keys, registered here (pasted as a JWK Set or one key) or published at a URL, the
  one algorithm its request objects use, and **Require signed requests**. A pasted private key is refused before it
  leaves the browser, and Clavia's refusals are shown where they point, each key's beside it. Requiring signed requests
  needs keys, and is not offered for the dashboard's own application, whose sign-in does not sign its requests.

## [0.12.0] - 2026-12-13

Released beside Clavia 0.12.0, at its number: nothing changes in the dashboard. Nothing to do on upgrading: no new
scope, no new setting. Clavia 0.12.0's clients carry new members (`jwks`, `jwks_uri`, `request_object_signing_alg`,
`require_signed_request_object`), which this version shows nothing of; managing them comes with
clavia-auth/clavia-dashboard#137.

## [0.11.2] - 2026-12-13

Requiring pushed authorization requests from an application, for Clavia 0.11.0. Nothing to do on upgrading: no new
scope, no new setting.

### Added

- **Require pushed authorization requests** (#134). An application that signs people in has a switch, beside
  **Require DPoP**, that makes it push each authorization request to Clavia first (RFC 9126): a request sent any other
  way is refused, and its parameters never travel in the browser's address bar. It is offered for the dashboard's own
  application too, whose sign-in already pushes its requests.

## [0.11.1] - 2026-12-13

What happens to the operator after they revoke a signing key, for Clavia 0.11.0. Nothing to do on upgrading: no new
scope, no new setting.

### Fixed

- **Revoking a key that signed the operator's own token** (#130). When Clavia's Management API issues JWT access
  tokens, a rotate and revoke, or a revoke, also revokes the operator's own dashboard token. Both confirmations now say
  so, and after the revocation the operator lands on a page that explains and asks them to sign in again, rather than
  a refused sign-in reported as `provider_error`.

### Changed

- **Built on `@clavia-auth/core` 0.13.1**, which fetches Clavia's key set again on an unknown key after five seconds
  rather than a minute: a sign-in right after a rotate and revoke works within seconds.

## [0.11.0] - 2026-12-13

The dashboard sets what Clavia 0.11 added: a next signing key, published before it signs and promoted by a rotation,
and revocation for a key that may be compromised. **Requires Clavia 0.11.0, with `bin/clavia management-api:register`
run first**: the dashboard asks for every scope, and Clavia refuses a sign-in that asks for `delete:signing_keys`
before it is registered. Give it to the administrators' role to see the revoke controls. The end-to-end suite runs
against Clavia's `edge`, which is 0.11.0 today.

### Added

- **A next signing key, and revocation** (#125, with Clavia 0.11's rotation). The Signing keys page shows each key's
  place: next (published, signs nothing yet), active, retired, revoked. **Rotate key** says which key takes over: the
  next key and how long it has been published, or a fresh key at once when there is none, in which case a notice
  offers **Prepare next key**. **Rotate and revoke**, for a key that may be compromised, puts a fresh key in place and
  revokes the active and next keys at once; **Revoke**, in a retired key's menu, withdraws that key. Both say what
  stops working at Clavia and at relying parties, and ask for a word to be typed. A key's certificate is now in its
  row's menu.

### Changed

- **Built on `@clavia-auth/core` 0.13 and `@clavia-auth/next` 0.11**, generated from Clavia 0.11.0. The new scope
  `delete:signing_keys` is asked for at sign-in, with every other scope.

## [0.10.0] - 2026-12-12

The dashboard shows what Clavia 0.10 added: each signing key's self-signed certificate, to copy or download for a
relying party that verifies tokens with a certificate. **Requires Clavia 0.10.0**, which Clavia's Compose kit pairs it
with; there is no new scope to register. The end-to-end suite runs against Clavia's `edge`, which is 0.10.0 today.

### Added

- **Each signing key's certificate** (#125, with Clavia 0.10's certificates). A key's **Certificate** button, on the
  Signing keys page, opens its certificate as PEM, to copy or download as `<kid>.pem`, with its SHA-1 and SHA-256
  fingerprints and when it expires. A key retired before Clavia certified it says it has none.

### Changed

- **Built on `@clavia-auth/core` 0.12 and `@clavia-auth/next` 0.10**, generated from Clavia 0.10.0. No new scope: the
  certificates come with `read:signing_keys`.

## [0.9.0] - 2026-12-12

The dashboard sets what Clavia 0.9 added: which applications may act for people on an API, and how far each may go,
from an API's new User access tab and an application's APIs tab. **Requires Clavia 0.9.0**, which Clavia's Compose kit
pairs it with; there is no new scope to register, and nothing changes for an API until an operator switches it. The
end-to-end suite runs against Clavia's `edge`, which is 0.9.0 today.

### Added

- **Which applications may act for people on an API, and how far** (#122, with Clavia 0.9's user grants). An API's
  new **User access** tab chooses whether every application may act for people on it or only granted ones, and grants
  each application what it may carry there, on top of the person's roles and consent. Switching to granted names the
  applications that lose access first; until then the grants are kept, not read, so they can be prepared. An
  application's **APIs** tab shows both kinds of grant: _As itself_ (client credentials) and _For people_ (code and
  device). A system API's show the shell commands. Creating an API offers the choice, every application preselected.

### Changed

- **Built on `@clavia-auth/core` 0.11 and `@clavia-auth/next` 0.9**, generated from Clavia 0.9.0. No new scope: user
  grants use `read:client_grants` and `update:client_grants`, the policy `update:resource_servers`.

## [0.8.0] - 2026-12-12

The dashboard sets what Clavia 0.7 and 0.8 added: passkey policies, applications nobody vetted, an API's token format
and which machine applications may call which APIs; and a Tools group, for the session's own token, JWTs and
authorization requests. **Requires Clavia 0.8.0, with `bin/clavia management-api:register` run and the two new scopes
given to the administrators' role first** (see Changed); operators see the new tabs once they sign in again. The end-to-end
suite runs against Clavia's `edge`, which is 0.8.0 today.

### Added

- **An application or an API can ask for a passkey** (#106, with Clavia 0.7's passkey policies). Their settings
  choose the sign-in strength: whatever the sign-in asks, a second factor, or a passkey (`mfa_policy`
  `phishing_resistant`). Clavia's refusal while passkeys are turned off on the server is shown at the field.
- **A password pool, or the `email` connection, can offer a passkey after sign-in** (#106): a switch on its page,
  and on no other kind of connection.
- **The audit log names a password removed** for passkeys only (`user.password_removed`).
- **Applications nobody vetted are marked, and can be listed** (#107, with Clavia 0.7's open registration): an
  application that registered itself with no initial access token carries an "Unvetted" badge, and the
  applications list filters on how they came in (`?registration=open` or `protected`).
- **An API can be opened to them** (#107): "Applications nobody vetted may get tokens" on an API's settings
  (`allow_openly_registered_clients`), never on the server's own API.
- **An operator the Management API asks for a passkey is sent to make one**, or to use theirs, and comes back to
  the page they were on (`acr_values=phr`), as for a second factor.
- **Machine applications can be bound to APIs** (#118, with Clavia 0.8's client grants): an application that uses
  the client credentials grant has an **APIs** tab, and an API a **Machine applications** tab, the same grants seen
  from both sides. A switch authorizes the pair and the API's permissions are ticked; narrowing or removing a grant
  says first that Clavia revokes the application's tokens on that API. The server's own APIs are shown with the
  `clavia clients:grant` command that grants them, never edited here. Reading needs `read:client_grants`, changing
  `update:client_grants`.
- **The audit log names an application's API access removed** (`client.grant_revoked`).
- **An API's token format** (#114): opaque or JWT (RFC 9068), chosen when the API is created and in its settings, the
  server's own API included.
- **Tools**, a group of its own in the sidebar (#115, #117):
  - **Session**: who is signed in and since when, the token format of the Management API (with a link to change it),
    and the scopes the session's access token carries. A JWT is shown decoded; the compact token reaches the browser
    only when the operator asks for it (_Reveal_), the one place a token does.
  - **JWT**: paste a JWT to read its header, payload and signature, with what each claim means and whether it is
    valid now, never verified and sent nowhere; or build one with the standard OpenID Connect claims, signed in the
    browser with a key made there (HS256 to HS512, RS256, PS256, ES256, or none).
  - **Authorization request**, for an operator with `read:clients`: the authorization URL, or the pushed request,
    for an application and an API, with PKCE, `state` and `nonce` made in the browser; then the callback read and
    the `curl` that redeems its code.

### Changed

- Built on `@clavia-auth/core` 0.10 and `@clavia-auth/next` 0.8, whose Management types follow Clavia 0.8.0. **Run
  `bin/clavia management-api:register` on Clavia 0.8.0 and give the administrators' role `read:client_grants` and
  `update:client_grants` before upgrading**: the dashboard asks for every scope its contract lists, and a Clavia
  without them refuses its sign-in (`invalid_scope`).
- The shell command on a machine application's page names the API with `--audience` (#119).

## [0.7.0] - 2026-12-06

The dashboard signs operators in with the Clavia SDKs, and its sidebar and Go to menu are easier to find your way
in. **Every operator signs in once more after the upgrade** (see Changed); no setting changes. Tested against
Clavia 0.7. Setting Clavia 0.7's passkey policies and opening an API to self-registered clients comes with
0.8 (#106, #107); until then the Management API sets them.

### Added

- **The authorization model's keywords are highlighted as it is typed** (#103), on an API's Authorization page.

### Changed

- **The sidebar's sections are grouped** (#102), and the Go to menu follows the same groups. It is wider, and its
  descriptions line up (#104).

- **Signing in is the Clavia SDKs'** (#84). The dashboard signs operators in with `@clavia-auth/next` on
  `@clavia-auth/core`, and calls the Management API through `@clavia-auth/core/management`'s client, with each
  operator's own access token as before; its own sign-in code and its copy of the Management API's contract are
  gone. Nothing changes in what an operator sees or may do, and no setting changes: the `DASHBOARD_*` and
  `CLAVIA_*` variables are read as before.
- **Every operator signs in once more after the upgrade.** Sessions sealed by the previous version do not open
  with the SDK, and the cookies have new names: `__Host-` cookies on the whole `management.{domain}` origin
  instead of `clavia_dashboard_session` on `/dashboard`. The Management API beside the dashboard reads bearer
  tokens only, so it does nothing with them; the `__Host-` prefix keeps a sibling subdomain from planting one.

## [0.6.1] - 2026-11-28

The image for arm64, beside Clavia 0.6.1's. Nothing needs doing on upgrade, nothing changes on amd64,
and it runs against Clavia 0.6.0 as well.

### Added

- **The image for arm64 too** (#92). `ghcr.io/clavia-auth/clavia-dashboard` (each release, its `X.Y`
  and `latest`, and `:edge`) is one manifest list for `linux/amd64` and `linux/arm64`, so `docker pull`
  on an arm64 host (AWS Graviton, Ampere, Apple silicon) takes the native image. Both are built from the
  same commit, each natively on a runner of its own. Nothing changes on amd64. Clavia's image does the
  same from 0.6.1 (clavia-auth/clavia#257).

## [0.6.0] - 2026-11-28

Fine-grained authorization, for the console of Clavia 0.6.0: an API's model, its versions, its
relationships and a decision tried, from the API's page.

**Upgrade Clavia first.** The dashboard asks for every scope of Clavia's Management API, now including
`read:relationships`. A Clavia that has not registered it refuses every dashboard sign-in with
`invalid_scope`. On Clavia 0.6.0, run `bin/clavia management-api:register`, give `read:relationships`
to your administrators' role, then deploy this release.

### Added

- **An API's authorization** (#48, for clavia-auth/clavia#133). A new Authorization tab on an API's
  page (system APIs have none):
  - **Model**: the model in OpenFGA's modelling language, its syntax checked before it is sent, the
    first-party machine clients that speak for the API, and whether a denial says its kind. Saving
    turns authorization on. Turning it off keeps the store; deleting the store cannot be undone, and
    both ask first.
  - **Versions**: every version of the model, newest first, the one in force marked.
  - **Relationships**: what the API wrote on one of its objects, read only, each subject linked to its
    page.
  - **Try a decision**: a question asked as the API's clients ask it, about a person by address or
    id, with an optional context, and what the answer means.

  Reading relationships and trying a decision need `read:relationships`. A Clavia that runs no
  OpenFGA shows the tab saying fine-grained authorization is off on the server.

- **Three audit event types** are named in the log and the webhook picker:
  `resource_server.authorization_enabled`, `_disabled` and `_model_written`.

### Changed

- **The contract is Clavia 0.6.0's.** A request Clavia's contract refuses is now `400`, not `422`
  (clavia-auth/clavia#239). The dashboard shows a `400` with `errors[]` as field errors, as it shows a
  `422`, so forms still point at the field at fault (#85).

## [0.5.1] - 2026-11-27

A fix to signing in, for the console of Clavia 0.5.1. Nothing needs doing on upgrade: no new setting, no
new scope, and it runs against Clavia 0.5.0 as well.

### Fixed

- **Signing in when Clavia cannot be reached** no longer answers an empty error page (#81). The browser
  lands on the signed-out page, which says Clavia cannot be reached, and the server's log names Clavia's
  host and why the connection failed: a refused connection, a name that does not resolve, a certificate
  Node does not trust (in development, `NODE_EXTRA_CA_CERTS` not set), or a timeout. The same holds at
  the callback, where a failed discovery or userinfo request also ended in an empty error.

## [0.5.0] - 2026-11-27

Branding, for the console of Clavia 0.5.0: an application's colour and logo on its sign-in pages, set from
its page.

### Added

- **Branding per application.** A Branding tab on an application that signs people in sets its accent
  colour (a picker and a hex field) and its logo (PNG, JPEG or WebP, at most 256 KiB), with a preview
  of the sign-in card wearing them; removing either gives the pages Clavia's back. For Clavia 0.5's
  branding (clavia-auth/clavia#25). Without `update:clients` the tab is read only.
- **A `:edge` container image.** `ghcr.io/clavia-auth/clavia-dashboard:edge` is the dashboard as `main` has it,
  rebuilt after its checks pass, for those who try their own changes against it (clavia's end-to-end suite
  does). It is not a release: run a version.

### Changed

- **Branding needs Clavia 0.5.0 or later**, which adds the logo operations and an application's accent
  colour: run its migrations first. The Branding tab is the only part of the dashboard that does; the rest
  runs against 0.4. No new scope and no new setting.

### Fixed

- After signing out, "Sign in" on the signed-out page could end on "That sign-in has expired" instead of
  Clavia's login page: the button ran the sign-in twice, each run storing a new attempt, and the browser
  could keep the cookie of the one Clavia was not sent. It runs once now.

## [0.4.0] - 2026-11-25

Integrations, for the console of Clavia 0.4.0: webhooks, SAML connections, SCIM provisioning,
custom claims and application metadata, with the audit log exported and the week's sign-ins charted.

### Added

- **Sign-in activity on the overview.** A chart of the last seven days' sign-ins and refused
  sign-ins, by day (UTC), in light and dark, with the numbers on the bars and in a table for screen
  readers. Drawn without a chart library, from the audit log's counts, and shown to those who may
  read it (`read:audit_events`).
- **Export the audit log as CSV.** The audit log's "Export CSV" button downloads every event matching
  the filters on screen, not just the page shown. The file is streamed from Clavia page by page, so a
  long log never sits in memory, and it stops at the moment the export began. Values a spreadsheet
  would read as a formula are neutralised. Needs `read:audit_events`, as the page does.
- **SAML connections.** Create a connection to a SAML identity provider from its metadata URL or an
  uploaded document, choosing which attribute names the person, which carries the address (and
  whether the provider verifies it), and the profile attributes, starting from a preset for Microsoft
  Entra ID, Okta, ADFS or Google Workspace. Signing requests, requiring encryption and requiring
  AES-GCM are options; the ADFS preset turns the GCM requirement off, since ADFS encrypts with CBC by
  default. The connection's page gives what the identity provider's administrator needs (entity ID,
  ACS URL, metadata URL, each with a copy button), shows the provider's certificates with their
  fingerprints and expiry, and refreshes the metadata when the provider rolls a certificate over. A
  SAML connection's options are fixed when it is registered, as Clavia has no way to change them.
- **SAML keys, beside the signing keys.** This server's keys as a SAML service provider, by
  certificate: what each is for, its place in the rotation (current, next, retired) and when the
  certificate expires, with a button for the next step of the rotation. Needs Clavia 0.4.0 or later.
- **Provisioning, on the connection page.** For a password pool, an OpenID Connect or a SAML
  connection: issue the token a directory (Entra ID, Okta) provisions its accounts with, and see
  the token and the SCIM base URL once, with copy buttons. Choose when it expires, which attribute
  names a person (`externalId` for Entra ID, `userName` for Okta), whether the addresses it sends are
  trusted and whether a delete deactivates. A token is flagged thirty days before it expires, and
  revoking one stops the directory at once. An enterprise connection can require provisioning, so only
  the people the directory sent can sign in. Roles have a switch for whether a directory's group may
  grant them, unavailable for a role holding a Management API permission. Needs Clavia 0.4.0 or later
  and the `*:provisioning_tokens` scopes.
- **A Webhooks section.** Register the addresses that receive Clavia's audit events, signed as
  Standard Webhooks: add one (its secret is shown once, with a copy button), change its URL, events
  and description, switch it on or off, rotate its secret (the old one still signs for 24 hours),
  send it a test and read its delivery log, with why each failed. The event picker offers the
  configuration and security events first, and says `token.issued` is most of the volume. Needs
  Clavia 0.4.0 or later and the `*:webhooks` scopes; registering, changing the URL or events,
  testing and the delivery log also need `read:audit_events`, and the page says so where it is missing.
- **Application metadata, on the user page.** A JSON editor for the facts operators keep about an
  account (a tenant, a plan, a department), which claim mappings copy into tokens. Saving replaces
  it whole, and Clavia's refusals (too large, too deep, a bad key) are shown with the key they name.
  Writing it takes `update:users_app_metadata` beside `update:users`: without it the editor is
  read-only and says which scope is missing.
- **Custom claims, on APIs and applications.** A Claims tab lists what an API's access tokens, or
  an application's ID tokens and userinfo answers, carry about the person: an email, a profile
  field, a path in the application metadata, their roles, or a fixed value, and for an application
  where each goes. Each refusal from Clavia appears on the row it names. A preview shows the claims
  one person would get from the rows as they stand, before they are saved. The tab is absent where
  Clavia refuses claims: the Management API, and third-party applications.
- **An Endpoints section**, open to every operator: the addresses an application or an API needs to
  work with Clavia, each with its host and a copy button, and the specification that defines it,
  linked to the RFC Editor or openid.net. It lists the issuer and its OpenID configuration, the
  endpoints Clavia's discovery document names (authorization, token, userinfo, JWKS, end session,
  revocation, introspection, registration and the others it offers), the Management API's base
  address, this dashboard's redirect, back-channel logout and post-logout addresses, and what
  Clavia says it supports (scopes, grant types, PKCE methods, signing algorithms). If discovery
  cannot be read, the page says so and lists what the dashboard's settings give.

### Changed

- **Needs Clavia 0.4.0 or later**, which adds the endpoints behind everything above. Run its
  migrations and seed its permissions first: the dashboard asks for every management scope when an
  operator signs in, and Clavia refuses a sign-in that names a scope it does not have (the dashboard
  then shows "provider error").
- **New scopes.** `update:users_app_metadata` (application metadata), `read:webhooks`,
  `create:webhooks`, `update:webhooks` and `delete:webhooks`, and `read:provisioning_tokens`,
  `create:provisioning_tokens` and `delete:provisioning_tokens`. The SAML keys use the signing keys'
  scopes. A role must grant a scope for an operator to use what needs it, and a session opened before
  it was granted has to sign in again to carry it. Nothing else to set up.

## [0.3.0] - 2026-11-23

Tokens and policies, for the console of Clavia 0.3.0: MFA policies and the step-up challenge,
signing keys, DPoP, and initial access tokens for clients that register themselves.

### Added

- **MFA policies.** Applications and APIs have a "Require a second factor" switch, which makes
  signing in through that application, or being issued a token for that API, take more than one
  factor. The Management API is among the APIs: switching it on makes every administrator sign in
  with a second factor. Someone signed in with one is asked for another without typing their
  password again; someone with none sets one up on the way, if their address is verified. It
  applies from the next sign-in.
- **The step-up challenge.** When the Management API refuses a token because the sign-in behind it
  used one factor (RFC 9470), the dashboard sends the operator to sign in again with the level it
  asks for, and back to the page they were on. A session under a minute old is not sent round
  again: the refusal is shown, so a step-up that does not help cannot loop.
- **A Signing keys section**, for operators holding `read:signing_keys`: the active key and the
  retired ones, with their key id, algorithm, state and dates, including when each leaves the
  published key set. An operator holding `create:signing_keys` can rotate the active key, after a
  confirmation that explains the grace period. Where Clavia keeps its keys at another provider,
  the page says so and offers no rotation.
- **Require DPoP of an application.** A switch on the application settings makes every token the
  application is issued bound to a key it holds (RFC 9449), and says what that asks of the
  application. The dashboard's own application cannot be switched: it sends no DPoP proofs, so
  requiring them would lock every operator out.
- **An Initial access tokens section**, for operators holding `read:initial_access_tokens`: the
  tokens that let software register itself as an application (RFC 7591), with their state (active,
  used up, expired, revoked), uses and expiry, searchable by description. An operator holding
  `create:initial_access_tokens` can issue one (a description, a number of registrations, a
  duration), and its value is shown once. With `delete:initial_access_tokens` they can revoke an
  active one, after a confirmation.
- **A self-registered application says so** on its settings page: when it registered and with which
  initial access token.
- **The audit log names the new events**: `session.stepped_up`, `initial_access_token.issued` and
  `initial_access_token.revoked`, and the initial access token as a target.

### Changed

- Needs Clavia 0.3.0 or later: these pages read Clavia's new fields and endpoints of the Management
  API. There is no new setting and no migration.
- **Three groups of scopes are new**: `read:signing_keys` and `create:signing_keys`, and
  `read:initial_access_tokens`, `create:initial_access_tokens` and `delete:initial_access_tokens`.
  The dashboard asks for every scope at sign-in, but an operator's role must grant them, and a
  session opened before upgrading does not carry them: they sign in again.
- Registration must also be switched on in Clavia (`CLAVIA_CLIENT_REGISTRATION=token`) for an
  initial access token to register anything; the page says so.

### Fixed

- In development, a refused sign-in showed an error page instead of the signed-out page after the
  server had reloaded a module.

## [0.2.0] - 2026-11-23

Passkeys, for the console of Clavia 0.2.0 (`docs/design/passkeys.md`, phases 1 and 2).

### Added

- **A Passkeys tab on every user**: what the account has registered (its name, whether a credential
  manager syncs it or it stays on one device, when it was added and when it was last used). An
  operator holding `update:users` can remove one, after a confirmation: for somebody who lost the
  device it lived on. The dashboard never sees a credential id or key, and removing a passkey does
  not touch the authenticator app or the recovery codes (they are turned off from the account
  menu).
- **The audit log names the passkey events**: `passkey.registered`, `passkey.renamed` and
  `passkey.removed`, so a removal shows in the log and in the user's activity, and
  `passkey.counter_regressed`, shown as a danger since a counter that goes back can mean a cloned
  authenticator.

### Changed

- Needs Clavia 0.2.0 or later: the tab reads Clavia's new passkey endpoints of the Management API,
  which are in no earlier version. No new scope, and no new setting.

## [0.1.0] - 2026-11-22

The first release: the administration console of Clavia 0.1.0. Operators sign in through Clavia and
manage it through its Management API, from a Next.js application that keeps every token on the
server.

### Added

**Signing in**

- Sign-in through Clavia as a confidential OAuth client (authorization code with PKCE, a state and
  a nonce, ID token checked), and sign-out that ends the Clavia session too.
- Back-channel logout: when Clavia ends a session, the dashboard ends the sessions it names.
- Sessions held on the server and sealed in Redis (AES-256-GCM); the browser holds only an opaque
  `HttpOnly` cookie. An access token is refreshed a minute before it expires, and a session lasts
  eight hours at most and one hour unused.
- A Content-Security-Policy with a fresh nonce on every request.

**The console**

- Users: search, create, edit the profile, set a password, deactivate and reactivate, turn
  two-factor off, delete; their roles, sessions, applications they allowed, linked identities and
  activity.
- **Send a password link** on a user: an invitation for an account with no password yet, a reset for
  one that has one, with the answer saying which mail went out. It needs `create:user_tickets`, and
  says so when the send limit is reached or the deployment sends no mail.
- Applications, APIs, roles with their permissions and holders, and connections, each listed,
  created, edited and deleted; a secret is shown once.
- Connections: the sign-up and verified-address switches, and audit labels for the self-service
  events.
- The audit log, filtered by event type, outcome, actor, application and date, with the details of
  each event.
- What an operator sees follows the scopes of their roles: a section they cannot read is not in the
  navigation, and an action they cannot take is hidden or explained.
- A command menu (`Ctrl/⌘ K`), light, dark and system themes, and loading states that stream rather
  than block.

**Running it**

- A container image, `ghcr.io/clavia-auth/clavia-dashboard`, published with each release.
- Settings, all read from the environment when the first request arrives: `DASHBOARD_URL`,
  `DASHBOARD_SESSION_SECRET`, `DASHBOARD_REDIS_URL`, `DASHBOARD_SESSION_LIFETIME` and
  `DASHBOARD_SESSION_IDLE_TIMEOUT`, plus the client credentials `make seed` prints in Clavia
  (`.env.example` lists them all).

### Not included

- Passkeys, signing keys and sign-in charts, which come with the next versions (0.2 to 0.4).
- Exporting the audit log.

[Unreleased]: https://github.com/clavia-auth/clavia-dashboard/compare/v0.22.0...HEAD
[0.22.0]: https://github.com/clavia-auth/clavia-dashboard/compare/v0.21.0...v0.22.0
[0.21.0]: https://github.com/clavia-auth/clavia-dashboard/compare/v0.20.0...v0.21.0
[0.20.0]: https://github.com/clavia-auth/clavia-dashboard/compare/v0.19.0...v0.20.0
[0.19.0]: https://github.com/clavia-auth/clavia-dashboard/compare/v0.18.0...v0.19.0
[0.18.0]: https://github.com/clavia-auth/clavia-dashboard/compare/v0.16.0...v0.18.0
[0.16.0]: https://github.com/clavia-auth/clavia-dashboard/compare/v0.15.2...v0.16.0
[0.15.2]: https://github.com/clavia-auth/clavia-dashboard/compare/v0.15.1...v0.15.2
[0.15.1]: https://github.com/clavia-auth/clavia-dashboard/compare/v0.15.0...v0.15.1
[0.15.0]: https://github.com/clavia-auth/clavia-dashboard/compare/v0.14.2...v0.15.0
[0.14.2]: https://github.com/clavia-auth/clavia-dashboard/compare/v0.14.1...v0.14.2
[0.14.1]: https://github.com/clavia-auth/clavia-dashboard/compare/v0.14.0...v0.14.1
[0.14.0]: https://github.com/clavia-auth/clavia-dashboard/compare/v0.13.1...v0.14.0
[0.13.1]: https://github.com/clavia-auth/clavia-dashboard/compare/v0.13.0...v0.13.1
[0.13.0]: https://github.com/clavia-auth/clavia-dashboard/compare/v0.12.0...v0.13.0
[0.12.0]: https://github.com/clavia-auth/clavia-dashboard/compare/v0.11.2...v0.12.0
[0.11.2]: https://github.com/clavia-auth/clavia-dashboard/compare/v0.11.1...v0.11.2
[0.11.1]: https://github.com/clavia-auth/clavia-dashboard/compare/v0.11.0...v0.11.1
[0.11.0]: https://github.com/clavia-auth/clavia-dashboard/compare/v0.10.0...v0.11.0
[0.10.0]: https://github.com/clavia-auth/clavia-dashboard/compare/v0.9.0...v0.10.0
[0.9.0]: https://github.com/clavia-auth/clavia-dashboard/compare/v0.8.0...v0.9.0
[0.8.0]: https://github.com/clavia-auth/clavia-dashboard/compare/v0.7.0...v0.8.0
[0.7.0]: https://github.com/clavia-auth/clavia-dashboard/compare/v0.6.1...v0.7.0
[0.6.1]: https://github.com/clavia-auth/clavia-dashboard/releases/tag/v0.6.1
[0.6.0]: https://github.com/clavia-auth/clavia-dashboard/releases/tag/v0.6.0
[0.5.1]: https://github.com/clavia-auth/clavia-dashboard/releases/tag/v0.5.1
[0.5.0]: https://github.com/clavia-auth/clavia-dashboard/releases/tag/v0.5.0
[0.4.0]: https://github.com/clavia-auth/clavia-dashboard/releases/tag/v0.4.0
[0.3.0]: https://github.com/clavia-auth/clavia-dashboard/releases/tag/v0.3.0
[0.2.0]: https://github.com/clavia-auth/clavia-dashboard/releases/tag/v0.2.0
[0.1.0]: https://github.com/clavia-auth/clavia-dashboard/releases/tag/v0.1.0
