# Field Flow unified tournament apps

Permanent public entry: `https://fieldflowapp.github.io/ctd-football-2026/fieldflow/`
App name: **Field Flow**. Use this same entry for all future tournament links,
new installations and the permanent QR. The public app always launches at the
catalogue; choosing an event does not create a separate app installation.

The **Admin** button opens **FF Admin** at
`https://fieldflowapp.github.io/ctd-football-2026/fieldflow/admin/`.
Keep both manifest IDs, scopes and launch URLs stable across seasons.

## Adding a tournament

1. Configure the event's scoring engine, data and tournament-specific permissions.
2. Register a unique slug and its sport, edition, public URL and verified admin
   authorization source in `fieldflow_tournament_catalog`.
3. Publish the catalogue row when ready. Set `published_at` to the actual time of
   publication; the central app lists newly published events first.
4. Refresh `catalogue.json`, the public offline directory snapshot, in the same
   release. Check the public view and the intended admin account before sharing.

New tournaments use the central apps; do not introduce per-event PWA identities
or replacement public entry URLs. Original engine URLs remain internal viewer
destinations and compatible bookmarks. Do not redirect them back to the catalogue:
that would make an embedded tournament load its own parent app.

## Current integration

- One public catalogue for Rugby, Volleyball, Hockey and Football, ordered by
  catalogue publication time descending. Event dates are separate fields.
- Six verified public sources: CDA Rugby, ABSCH Football, CTD Football,
  CTD Volleyball, Intercolour Rugby and Intercolour Hockey.
- Four Supabase-backed admin engines share the tournament-specific persistent
  session: CTD Football, CTD Volleyball, ABSCH Football and CDA Rugby.
- One assigned tournament opens directly. Multiple assignments show a selector.
  Reopening with no route always follows that rule; an authorized deep link can
  explicitly select a tournament. No assignments gives an explanatory empty state.
- Existing tournament views run inside the common app with a persistent back /
  switch-tournament bar. Their scoring engines, records and original URLs remain.
- Browser Back returns from a tournament to the catalogue, including shared links
  and automatic admin entry. Set an iframe's destination before attaching it;
  navigating an attached blank iframe adds an unwanted blank history entry.
- Public tabs in CDA Rugby, CTD Football, CTD Volleyball and ABSCH Football keep
  native Back/Forward history through `tournament-navigation.js`. Cross-origin
  archives keep the browser's normal internal navigation.
- The older Apps Script Intercolour archives are public integrations. Their
  original administration has not been replaced with Supabase authentication.

## Data and access

`db/fieldflow_catalog.sql` adds the metadata-only directory and the
`security_invoker` view `fieldflow_my_tournaments`. The view derives permissions
from the original `tournament_admins`, `system_admins`, `absch_football_my_role()`
and `cda_2026_editors` authorization sources. It never grants result-editing rights.

Anonymous users can read published catalogue metadata, not admin assignments.
Only existing super-admins can edit catalogue metadata. Do not add a catalogue
row for a new event until that event has its own configured data and permissions.

Shared school logos remain referenced from the current official asset source.
No student roster is added. Athletics and Academics tables are not modified.

## Authentication

All integrated tournament admin pages use the same pinned browser SDK and
`fieldflow-tournaments-auth-v1` storage key on `fieldflowapp.github.io`.
The session includes refresh tokens; passwords are never stored by the app.
The unique storage key avoids borrowing or clearing Athletics/Academics sessions.
Do not put tokens in URLs, iframe messages, logs, source files or catalogue rows.

The central admin validates the user and fetches assignments from Supabase.
Authorization is enforced again by each original backend. The portal rechecks
access on return to the foreground and every minute while visible. Network
failure blocks opening a tournament until assignments can be verified.

## PWA and deployments

Two stable manifest identities: Field Flow (white official icon), FF Admin (blue).
Installation is user-confirmed. Existing per-event installations retain their
identities; use these central URLs for new installations and the permanent QR.
Do not promise silent OS-level replacement of previously installed apps.

Service-worker caches are separately scoped and named. Neither worker caches
authentication, backend responses or live results. Public catalogue fallback is
a snapshot of public metadata only. Admin updates never force-reload a result
entry screen. Admin applies updates automatically on the tournament selector or
an empty sign-in screen. Inside a tournament, an operator can update after saving
or choose **Después**; returning to Torneos applies the pending version. Changes
activated in another window never reload an open editor. `updates.js` listens for
controller changes before activation and clears obsolete update prompts.

Phone layouts use touch manipulation to avoid double-tap zoom while retaining
intentional pinch zoom. Inputs use readable type and controls have larger touch
targets. `app-layout.js` also applies these rules to same-origin tournament views;
external Apps Script archives retain their own styles. The common viewer follows
the usable viewport when the keyboard or browser toolbar changes its height,
without resizing its layout during intentional magnification.

Deploy this repository first so the vendored SDK is available, then deploy the
CDA session bridge in `fieldflowapp/rugbytournaments`. Keep both repositories'
deployments passing before announcing the central app.

## Verification

`node --test tests/fieldflow.test.mjs`

`python tests/fieldflow_navigation_browser.py` verifies native Back/Forward,
shared links, reloads, internal tabs and both admin assignment flows with mocked
authentication and APIs. Set `FIELDFLOW_TEST_CHROMIUM` to a Chromium executable
when the default Playwright browser is unavailable.

`python tests/fieldflow_touch_browser.py` verifies phone widths, touch controls,
focus, emulated magnification, usable-height changes and unsaved score entry.
Device testing remains necessary for OS-specific keyboard and pinch behavior.

`python tests/fieldflow_updates_browser.py` uses real service-worker registrations
on localhost to verify upgrades, deferred score entry, multiple windows, first
installation and partially completed sign-in. No live credentials or writes.

Database checks must cover anonymous access; no assigned tournament; one CDA-only
editor; a Football-only editor assigned to two tournaments; and owner access.
Browser tests cover mobile/desktop catalogue, filters, deep links, persistent
login, selector behavior, logout and unavailable permission services. Verify
that existing result-record digests are unchanged after integration.

## Follow-up work

This release unifies access and navigation. It does not migrate original scoring
engines to a new generic schema, change match rules, or implement a central team
subscription / push notification service. Those require separate versioned work.
