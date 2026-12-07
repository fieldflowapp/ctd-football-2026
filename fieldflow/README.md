# FieldFlow unified tournament apps

Public: `/ctd-football-2026/fieldflow/`
Admin: `/ctd-football-2026/fieldflow/admin/`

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

Two stable manifest identities: FieldFlow (white official icon), FF Admin (blue).
Installation is user-confirmed. Existing per-event installations retain their
identities; use these central URLs for new installations and the permanent QR.
Do not promise silent OS-level replacement of previously installed apps.

Service-worker caches are separately scoped and named. Neither worker caches
authentication, backend responses or live results. Public catalogue fallback is
a snapshot of public metadata only. Admin updates never force-reload a result
entry screen; the operator is offered an update after saving.

Deploy this repository first so the vendored SDK is available, then deploy the
CDA session bridge in `fieldflowapp/rugbytournaments`. Keep both repositories'
deployments passing before announcing the central app.

## Verification

`node --test tests/fieldflow.test.mjs`

Database checks must cover anonymous access; no assigned tournament; one CDA-only
editor; a Football-only editor assigned to two tournaments; and owner access.
Browser tests cover mobile/desktop catalogue, filters, deep links, persistent
login, selector behavior, logout and unavailable permission services. Verify
that existing result-record digests are unchanged after integration.

## Follow-up work

This release unifies access and navigation. It does not migrate original scoring
engines to a new generic schema, change match rules, or implement a central team
subscription / push notification service. Those require separate versioned work.
