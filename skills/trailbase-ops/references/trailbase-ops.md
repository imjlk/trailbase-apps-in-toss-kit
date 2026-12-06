# TrailBase Ops Reference

Feature guides live in `docs/en/` (Korean in `docs/ko/`); start from
`docs/en/index.md`. This page keeps only the rules that the checks and docs do
not already settle.

## Migrations, Reset And Fresh Start

- Safe additive changes are new tables, indexes, views, nullable columns,
  backfills and defaulted compatible columns. Anything else needs an explicitly
  approved destructive migration or reset.
- Baseline rewrites are only for an explicit reset, local-only cleanup or a
  deliberately disposable early deployment.
- `TRAILBASE_FRESH_START_TOKEN` together with the repo's confirmation variable is
  destructive. Leave both empty in normal production runs. A new token requests
  another reset.
- Consumer repos keep `apps/trailbase/traildepot-template` as the tracked
  schema and config source. `traildepot` is runtime output: keep it ignored and
  do not symlink it. Read `trail --help` or the repo scripts before assuming CLI
  flags.

## Record API And Public Surface

- The public Record API is read and subscribe only, unless the app documents
  otherwise. Writes go through WASM endpoints, where authorization and
  invariants live.
- Never expose raw Toss user keys, HMACs, sealed values, secrets or admin-only
  projections through the Record API or in user-visible responses.

## Auth Principals And Identity

- Bootstrap Apps in Toss identities into TrailBase `_user`, and return the
  official auth, refresh and CSRF tokens. Use
  `trailbase_guest_common::trailbase_auth::ensure_verified_auth_user_tx` and
  `login_anonymous_auth_user_with_password_rotation` instead of app-local inserts.
- Synthetic `_user.email` values are service-managed. Keep provider emails in
  provider metadata until they are verified and promoted on purpose.
- Track app auth state (`anonymous`, `toss_linked`, `email_linked`, `disabled`)
  separately from TrailBase email verification. Custom endpoints reject
  `disabled` users even while an old token still works.
- When a provider identity collision makes another `_user` canonical, write the
  alias before you return tokens. Bootstrap checks aliases before it creates or
  resurrects rows.
- Rate-limit anonymous bootstrap before `_user` creation or login attempts.
- Rotate encryption keys with `trailbase_toss_identity::TossIdentityKeyRing`.
  Deploy every reader before any writer, and keep old keys for retained backups.
  Never log cursors, keys, plaintext or ciphertext.

## Client Bootstrap

- WebView SDK 3 apps use `ait-web` (`docs/en/web-adapters.md`). Existing React
  Native apps move over with `docs/en/webview-migration.md`.
- Classify credential errors narrowly. Network, disabled-account and permission
  errors must not erase sessions or start an anonymous bootstrap. `disconnect()`
  is local cleanup, not a server unlink (`docs/en/session-lifecycle.md`).
- A client SDK event, status or attempt ID never authorizes a server benefit.
  The server decides eligibility, quotas and grants.
- When network status is unknown, do not lock users out. Never replay mutations,
  and never infer that a review was completed.

## Ledgers, Workers And Analytics

- Prefer the kit SQL templates and `trailbase_guest_common` helpers over copying
  SQL between apps. Keep functional ledgers (messages, promotions, IAP, rewards,
  ad-skip tickets) in the product database, never in the `analytics` sink.
- An in-flight send whose lease expired has an UNKNOWN outcome: do not resend it
  automatically. Commit the dispatch permit before sending. Stop legacy workers
  before you migrate.
- IAP local grants leave `completed_at` empty until Toss confirms completion.
  Promotion recovery stays bound to the stored recipient and transaction key.
- Ledger Doctor and reporting output never authorizes a grant, resend, retry or
  state change. Re-read the live state and use the existing guards.
- Analytics writes use one transaction per batch and never run DDL per request.

## Deployment And The mTLS Proxy

- Deploy with build or pull followed by `up -d --no-deps --force-recreate
  trailbase`.
- Application services see only the internal proxy URL and bearer token.
  Supply tokens through env variable names, never in config text.
- Production images use exact SemVer or minor tags, not `edge` or `latest`.
- Before you enable a newly required proxy adapter, run the Release Doctor
  `proxy-capabilities` check. It confirms what the proxy implements, not whether
  upstream is ready.
- Keep bootstrap timing diagnostics opt-in and bounded in time. Never send
  credentials over an unprotected network.
- Passing kit-reference evidence never authorizes a release, and it does not
  replace consumer, device or restore checks.
