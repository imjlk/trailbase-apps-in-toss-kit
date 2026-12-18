# TrailBase Upstream Tracking

This repository is a reusable AppsInToss integration kit for TrailBase-backed
services. It does not vendor the TrailBase server. TrailBase server, client,
runtime, and Rust toolchain changes are tracked as upstream compatibility
inputs.

## Official Upstream Sources

- GitHub repository: https://github.com/trailbaseio/trailbase
- GitHub releases: https://github.com/trailbaseio/trailbase/releases
- CHANGELOG: https://raw.githubusercontent.com/trailbaseio/trailbase/main/CHANGELOG.md
- Website/docs: https://trailbase.io/

## Compatibility Policy

These values are policy values for this kit.

- Kit minimum supported TrailBase server: `TBD`
- Last verified TrailBase server: `0.38.0`
- Last verified TrailBase release date: `2026-12-16`
- Upstream latest TrailBase server: `0.38.0`
- Upstream latest TrailBase release date: `2026-12-16`
- Upstream Rust MSRV/MVRV from release notes: `1.93`
- Upstream Rust toolchain from release notes: `1.95`

Do not automatically raise the kit minimum supported TrailBase server. Raise it
only after consumer-app smoke tests pass.

The manual server compatibility values are mirrored in
`data/trailbase-compat-policy.json`. That file is intentionally not generated
from the upstream latest release, because latest upstream and supported-by-this-kit
are different signals.
TrailBase `0.38.0` is now the last version verified with the disposable kit
WASM/auth/Record API/SSE fixture and the analytics multi-database smoke. Run
`bun run trailbase:wasm:smoke` and
`bun scripts/smoke-trailbase-analytics-multidb.mjs` to reproduce it with Docker.
The smoke uses explicit proxy stub mode and never touches a consumer checkout or
deployment. Consumer device and production checks remain
app-owned; the kit minimum stays TBD.

Rust tool versions are surfaced in both `.mise.toml` and `rust-toolchain.toml`.
`mise` is the preferred developer entrypoint for installing the repo toolchain,
while `rust-toolchain.toml` keeps Cargo, rustup, editors, and CI compatible with
standard Rust project behavior.

`bun run trailbase:rust-policy:check` accepts both LF and Windows CRLF checkouts
without rewriting files. Synchronization preserves existing CRLF line endings
when a real policy value changes; version mismatches still fail `--check`.

After pulling a new `.mise.toml`, run `mise trust` once for this checkout, then
`mise install` to install the pinned tools.

## Renovate-Tracked Upstream Versions

<!-- renovate: datasource=github-releases depName=trailbaseio/trailbase extractVersion=^v(?<version>.*)$ versioning=semver -->
- `trailbase-server-github-release`: `0.38.0`

<!-- renovate: datasource=crate depName=trailbase-wasm versioning=cargo -->
- `trailbase-wasm`: `0.6.1`

<!-- renovate: datasource=crate depName=trailbase-client versioning=cargo -->
- `trailbase-client`: `0.10.1`

<!-- renovate: datasource=npm depName=trailbase versioning=npm -->
- `trailbase-js-client`: `0.14.4`

If you edit these Renovate marker blocks or `renovate.json`, validate the
configuration with `bun run renovate:validate`. The command installs the
Renovate validator through `npx` for that run, so the validator does not need to
be committed as a dependency.

## Reviewed Compatibility Delta

- `0.29.0` adds username-based and anonymous auth, makes `_user.email`
  case-insensitive, and stops normalizing email values. The kit continues to
  map Apps in Toss identities to TrailBase `_user`; consumer auth smoke tests
  should cover existing synthetic identities and session bootstrap.
- `0.30.0` changes the custom Rust server construction API. This kit does not
  ship a custom TrailBase server binary, but consumers that do must update their
  `api::serve()` or `Server::init*` integration.
- `0.31.0` changes batch/transaction Record API responses to return one result
  per operation. Consumers using those APIs must update response parsing.
- `0.31.1` deprecates `--data-dir`/`DATA_DIR` in favor of `--depot`/`DEPOT`.
  The kit runtime intentionally keeps the accepted legacy `--data-dir` spelling
  for compatibility with older servers such as `0.28.6`; switch the runtime
  command only after the minimum supported server is raised past versions that
  lack `--depot`.
- The latest Rust client is `0.10.1`, the latest JS client is `0.14.4`, and
  `trailbase-wasm` is now `0.6.1`. The kit's optional JS peer range
  `>=0.12.1 <1` already admits `0.14.4`.

## Release Watch Outputs

The `TrailBase release watch` workflow writes upstream snapshots to:

- `data/upstream/trailbase/latest-release.md`
- `data/upstream/trailbase/version-policy.json`

Before merging a release-watch PR, manually refresh
`data/upstream/trailbase/latest-release-ko.md` for the generated English snapshot
and verify its tag, publication timestamp, and links. Update upstream-latest
version/date in both tracking documents in the same review. The workflow PR
checklist requires these steps; the snapshot script does not translate notes.
Keep the manual last-verified and minimum-server policy unchanged until consumer
compatibility testing is complete.

The snapshot script reads the latest GitHub release first. If the release notes
do not mention Rust policy, it falls back to the newest matching TrailBase
CHANGELOG section that mentions Rust MSRV/MVRV or toolchain changes.

Configure a repo secret named `TRAILBASE_RELEASE_WATCH_TOKEN` before relying on
the scheduled release-watch workflow. Use a fine-grained PAT or GitHub App token
that can push branches and open pull requests for this repository. The workflow
uses this non-default token so generated PRs trigger downstream `pull_request`
checks automatically. If the secret is missing, the workflow fails fast instead
of opening a PR with no automatic CI.

## Consumer Server Version Advisory

Consumer apps own their copied Docker Compose files and TrailBase server image
tags. This kit therefore does not fail CI just because a consumer is behind
upstream latest. Older versions can be valid when the app has pinned and tested
them.

Use the advisory checker from a consumer app when you want CI or a deployment
runbook to surface the relationship between that app's TrailBase server tag and
this kit's manual policy:

```bash
node vendor/trailbase-apps-in-toss-kit/scripts/check-trailbase-version-policy.mjs \
  --compose docker-compose.yml

node vendor/trailbase-apps-in-toss-kit/scripts/check-trailbase-version-policy.mjs \
  --image trailbase/trailbase:0.38.0

CI_STRICT=1 node vendor/trailbase-apps-in-toss-kit/scripts/check-trailbase-version-policy.mjs \
  --version 0.38.0
```

In non-strict mode the script warns and exits successfully. In strict mode it
fails only when it can see a concrete policy violation, such as a version below
the declared kit minimum, a version newer than the last verified version, or a
moving/unparseable server image tag. If the kit minimum is still `TBD`, the
script skips the minimum-version gate while still checking the last verified
upper bound.

## Review Checklist When TrailBase Changes

- Check release notes for breaking API behavior.
- Check Record API, auth, realtime subscription, WASM runtime, and auth-ui notes.
- Check whether TrailBase raised Rust MSRV/MVRV or toolchain.
- Run Rust WASM guest checks against the policy toolchain.
- Run consumer smoke tests with a real or stub TrailBase instance.
- Update templates only after compatibility is verified.

## Guest ABI and Auth Migration

Before upgrading a consumer from `0.33.14`, check its `UserIdentifier` policy:
`0.33.16` changes the undefined-policy fallback to `ONLY_EMAIL`. External users
without email addresses may stop authenticating unless the application explicitly
chooses a suitable policy such as `REQUIRE_USERNAME`. Re-test provider login with
the intended account identifiers rather than relying on the old fallback.

The verified baseline moved from `0.33.14` to `0.35.9` on 2026-11-03. `0.35.9`
includes the timing-based account-enumeration side-channel fix (`0.33.23`),
password hashing off the async runtime with a five-second timeout (`0.34.2`),
uniqueness across `email`/`unverified_email` with a periodic clean-up of stale
users missing email verification (`0.34.4`), and the Wasmtime security updates
(`0.34.7`, `0.35.2`, `0.35.8`). The clean-up only removes users without a
verified email. The kit's modern helpers write the verified service email
directly, so anonymous service principals are not cleaned up. Consumers still on
`0.33.14` should move to the new pair; review auth data and session behavior and
run the application's own smoke tests before rollout.

TrailBase `0.34.0` changes relative `ATTACH DATABASE` paths in the asynchronous
WASM SQL host from the process working directory to `<depot>/data` and disallows
parent-directory references. `Transaction::execute` still runs attachment through
SQLite directly through `0.38.0`, using the process working directory for relative
paths. Check the SQL API before changing a bound fallback path; see the
[analytics fallback initializer](analytics.md) for the API distinction and
upstream source references. The kit's smokes do not attach a database from WASM,
so consumers must verify that writes before and after upgrade reach the same
existing file.

Other intervening changes also need consumer attention: `0.33.15` constrains
databases attachable by WASM and adds guest `execute_batch`; `0.33.18` corrects
batch/transaction error propagation from 500 to 400, which can change retry
classification; `0.33.22` returns Rust guest panics immediately and removes trapped
instances from the shared pool and adds JS/TS WASM `execute_batch`; `0.34.3` fixes timeouts for long-running WASM jobs.
The `0.34.5` transaction API rejects unsupported file writes, and `0.34.6` adds
`--runtime-extra-components` for components outside `<depot>/wasm/`. Review custom
jobs, batch error handling and component paths alongside auth and auxiliary DBs.

`0.35.0` allows file writes inside transactions and batch operations (`0.36.0`
removes that file support again; see below), and batch
insertions now return a placeholder "skipped" id for conflicts ignored by the
API's conflict policy instead of omitting them. Consumers that pair batch insert
results with request positions, or that treat every returned id as a created
record, must update that parsing. Kit packages do not issue batch insertions.
`0.35.2` fixes graceful DB shutdown under busy backlogs, adds `trail migration`
for applying migrations without starting the server, and updates Wasmtime for
security advisories. Fresh-start and migration runbooks can adopt that command
only after the consumer's pinned server includes it.

TrailBase 0.32 changed the component interface. This checkout now builds with
`trailbase-wasm` 0.6.1 and must be deployed together with a compatible server;
0.38.0 is the verified pairing. Rebuild all consumer Rust components and update
the first-party auth-ui component following the upstream component instructions.
Keep a consumer on its previous kit/server pair until that coordinated migration
is ready. The unchanged TBD minimum policy is not a claim that new components run
on pre-0.32 servers.

TrailBase 0.31.2 replaced `_user.verified` with a separate `unverified_email`
column; non-null `email` now represents a verified address. The kit detects the
schema inside the transaction. Legacy helpers still use the verified flag; modern
helpers write the verified service email directly and can promote an existing
unverified-only service principal without resetting its password. They do not
overwrite a verified account's pending email change or silently choose between
ambiguous unverified service identities. Official login and password rotation
remain the token authority.

The reviewed upstream delta also includes nested JSON subscription fixes in
0.31.3, recycled Rust guest state and auth-ui metadata changes in 0.32, stronger
refresh-token entropy and OAuth/cookie fixes in 0.33, admin UI/SQL tooling
changes through 0.33.14, and the 0.33.15–0.38.0 changes in this section. No Postgres
compatibility claim is added; this kit's SQL and integration smoke remain
SQLite-based. Keep request/user state out of global Rust guest caches because
guest instances may serve multiple requests.

The CI smoke compiles `compat_smoke` only with the explicit `compat-smoke` feature,
starts disposable Docker containers on a private network with a loopback host
port, applies the functional-ledger templates, checks auth/ACL/SSE, and removes its
containers/network/depot afterward. Never install this fixture in a real service.
It does not validate actual Toss certificates, purchases, auth-ui UX, or a
consumer's full application migrations.

`0.35.6` adds an SSE anti-buffering header and improves SQLite WAL and shutdown handling. `0.35.7` enables HTTP/2 negotiation for multiplexed SSE streams, separates the WASM SQLite extension runtime from HTTP handlers, and refines shutdown order.

`0.35.8` mostly addresses Wasmtime security advisories, opens multi-database SQLite connections with an in-memory `main`, and applies base and user migrations on non-default `main` databases. `0.35.9` returns 401 from `/api/auth/v1/logout` when not signed in, stops redirecting JSON requests there, and updates dependencies for security advisories. Both are covered by the `0.35.9` verified baseline.

`0.35.10` fixes an issue where the internal ids of read-only files could be discovered through the list API and the files then deleted, and parses UUIDs more consistently by ignoring whitespace. `0.35.11` stops sending change events for rolled-back transactions. `0.35.12` simplifies the hook/subscription lifecycle and fixes a race between record-level subscriptions and record deletion that could leave an orphaned subscription. None of the three release notes mention Rust MSRV/MVRV, toolchain, or WASM component interface changes. All three are covered by the `0.36.1` verified baseline. Consumers that store files in record columns should pick up the `0.35.10` fix after their own smoke tests.

`0.36.0` adds opaque, encrypted file tokens so partial updates can add or remove individual files in a `std.FileUploads` column; a token is bound to one record and column, so a file cannot move between columns. It also strengthens file write consistency: creates and updates succeed only once file contents are written and every reference points to a valid file. To keep that guarantee, `0.36.0` removes file support from batch operations and transactions, undoing the `0.35.0` allowance, and separates the request, response and storage representations of file uploads. Kit templates and packages declare no file upload columns and send no batch or transaction Record API requests, so the kit itself is unaffected. Consumers that write files through batches or transactions must move those writes to single-record create/update calls, and consumers with file columns should re-test file reads, writes and partial updates before upgrading.

`0.36.1` adds `ProxyConfig` (`server.proxy` in `config.textproto`) for a known, trusted reverse-proxy topology. `client_ip_header` selects the header the client IP is taken from for logging and rate limiting, including `auth_ip_rate_limit`, and `trusted_proxies` lists proxy addresses to skip right-to-left in `X-Forwarded-For`; `0.36.1` parses these entries as exact IP addresses, not CIDR ranges. When `proxy` is unset, TrailBase keeps the permissive fallback that takes the first of several proxy headers it finds, which a client can forge whenever its request does not pass through a proxy that sets those headers. Kit templates do not set `server.proxy`. Consumers deploying behind a reverse proxy, for example Coolify's, should evaluate an explicit setting: `X_FORWARDED_FOR` when a single appending proxy fronts TrailBase, `trusted_proxies` for each additional hop, or a CDN header such as `CF_CONNECTING_IP` only when that CDN is the sole path in. `0.36.1` also persists Admin UI ERD node positions and updates Rust and JavaScript dependencies for security advisories; between `0.35.9` and `0.36.1` this includes Wasmtime `48.0.9` and `jsonwebtoken` 12.

`0.36.2` adds an Admin UI page for the `server.proxy` settings introduced in `0.36.1`, so operators can set the client-IP header and trusted proxies without editing `config.textproto`, and updates Rust dependencies for Wasmtime security advisories (Wasmtime `48.0.9` to `48.0.10`). The upstream diff touches no WASM host, WIT or guest crate sources, so guest components need no rebuild for this step. The Wasmtime fixes live in the server's WASM host, so consumers that run Rust WASM guests should move their server pin to `0.36.2` after their own smoke tests.

None of the `0.36` releases change the Rust MSRV/MVRV (`1.93`) or toolchain (`1.95`), `bun run trailbase:rust-policy:check` stays synchronized, the upstream WASM host sources are unchanged since `0.35.9`, and `trailbase-wasm` remains `0.6.1`. The verified baseline moved from `0.35.9` to `0.36.1` on 2026-11-22, then to `0.36.2` the same day: the disposable WASM smoke (with and without the operations hold), the analytics multi-database smoke and the owned-currency SQL smoke pass against `trailbase/trailbase:0.36.2`. This is not consumer device or production validation, and the kit minimum stays TBD.

`0.36.3` is the last release before the multi-tenancy work and updates dependencies for security advisories.

`0.37.0` adds early multi-tenancy. A tenant template (`tenant_templates` in `config.textproto`, migrations under `<depot>/templates/<name>`) defines a schema, and a Record API with `tenant_template` routes each signed-in member to a separate database per tenant at `<depot>/data/<template>/<tenant-id>.db`. The config change is additive (`Config.tenant_templates` and `RecordApiConfig.tenant_template`), and kit templates use neither. Upstream lists these limitations: no foreign keys across databases, no Admin UI for template migrations or memberships, no hot reload of template migrations, no Postgres, and not every client library can sign in with a tenant yet. `0.37.1` rejects protocol-relative URIs in `?redirect_to=`. Kit code passes no `redirect_to`; consumers that send their own auth redirect targets should use absolute or path-only URLs. `0.37.2` re-enables the default features of the `regex` crate to fix version parsing. `0.37.3` adds change subscriptions for multi-tenant APIs and updates dependencies for security advisories.

From `0.36.2` to `0.37.3` the upstream diff touches no WASM host, WIT or guest crate sources (the guest crate manifest only bumps dependencies), the Rust MSRV/MVRV (`1.93`) and toolchain (`1.95`) stay the same, and `trailbase-wasm` remains `0.6.1`, so guest components need no rebuild for this step. The verified baseline moved from `0.36.2` to `0.37.3` on 2026-12-06: the disposable WASM smoke (with and without the operations hold), the analytics multi-database smoke and the owned-currency SQL smoke pass against `trailbase/trailbase:0.37.3`. Consumers should move their server pin after their own smoke tests to pick up the security updates in `0.36.3`, `0.37.1` and `0.37.3`. This is not consumer device or production validation, and the kit minimum stays TBD.

`0.37.4` adds an `invalidate_sessions` option to the change-password API that defaults to true, so a password change through the auth API now ends every session of that user (OWASP 3.3.3). Kit helpers write service-principal password hashes through SQL and then sign in through the official login API, so they do not take this path. `0.37.5` consumes the PKCE code verifier on use, fixes re-sending pending verification emails and updates dependencies for security advisories. `0.37.6` rejects record-listing `order` columns that start with `_`, are excluded from the Record API or hold JSON, and updates SQLite to 3.55. Kit packages send no `order` parameter; consumers that sort by such a column must change that query. `0.37.7` adds OAuth account link and unlink flows with a new `oauth_unlink_template` email template, rejects TOTP secret re-registration, consumes OTP codes so they cannot be reused within their TTL, and constrains WASM uninstall paths more strictly. `0.38.0` strips JWTs and email addresses from some auth API logs by moving the email-confirmation token from a path parameter to the `?claim=` query parameter (`/api/auth/v1/verify_email/confirm` and `/api/auth/v1/change_email/confirm`), requires a TOTP code when an MFA account changes its email or username, and fixes cookie removal in some browsers. Kit templates ship no custom email templates, and kit code calls only the login, refresh and logout auth APIs. Consumers with custom verification or change-email templates must build their links with `?claim=`, and consumers that call `change_email` or `change_user` directly must pass a TOTP for MFA accounts.

From `0.37.3` to `0.38.0` the upstream diff touches no WASM host, WIT or guest crate sources (the guest crate manifest only bumps `wit-bindgen`), the Rust MSRV/MVRV (`1.93`) and toolchain (`1.95`) stay the same, and `trailbase-wasm` remains `0.6.1`, so guest components need no rebuild for this step. The verified baseline moved from `0.37.3` to `0.38.0` on 2026-12-18: the disposable WASM smoke (with and without the operations hold), the analytics multi-database smoke, the owned-currency SQL smoke and the functional-ledger SQL smoke pass against `trailbase/trailbase:0.38.0`. Consumers should check the email-template and `order` notes above, then move their server pin after their own smoke tests to pick up the auth hardening in `0.37.4`–`0.38.0`. This is not consumer device or production validation, and the kit minimum stays TBD.
