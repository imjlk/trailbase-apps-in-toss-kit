---
name: trailbase-ops
description: Use when working on TrailBase-backed AppsInToss services, including SQL migrations, baseline reset decisions, Record API ACL/config.textproto changes, Rust WASM guests, WebView client bootstrap adapters, Coolify deployments, production checks, fresh-start handling, or mTLS proxy operations.
---

# TrailBase Ops

Guardrails for TrailBase schema, Record API, WASM, client bootstrap, deployment
and mTLS proxy work in Apps in Toss services. Load
[references/trailbase-ops.md](references/trailbase-ops.md) when a task touches
migrations, production data, auth principals, client session bootstrap,
`config.textproto`, deployment or certificates.

This skill is not the source of truth for the Apps in Toss SDK or APIs. For SDK,
Login, IAP, Promotion, Smart Message, Granite, TDS or review-policy questions,
search the official docs first with short Korean queries.

## Workflow

1. Decide whether production or production-like data may exist. Treat it as
   durable unless the user explicitly asks for a reset.
2. When data must be kept, add a forward-only migration. Never rewrite baseline
   SQL.
3. Before you change baseline SQL or fresh-start behavior for a requested reset,
   confirm that discarding data compatibility is intended.
4. When Record API exposure changes, update `config.textproto` in the same change
   and run the app's ACL and production checks.
5. Keep the TrailBase `_user` principal and the official auth token flow. Never
   add app-owned `users` auth tables, mint JWTs or write `_session` rows.
6. Before you write app-local SDK, storage, login or session wrappers, check what
   the kit already exports: `ait-web` and `ait-core` for WebView, and
   `trailbase-client` for transport. Never import a helper name that is not
   exported yet.
7. After Rust WASM changes, run the `wasm32-wasip2` check.
8. When deployment or proxy settings change, verify the production env, the
   Compose shape and the certificate mounts.

## Safety Defaults

- TrailBase is a single-writer SQLite service. Recreate the service, and never
  use rolling updates or `docker compose down` in production.
- Toss Login `referrer=SANDBOX` is a real SDK result. In `proxy` or `forward`
  mode, exchange its code through the mTLS proxy. Limit local stubs to explicit
  stub mode or simulator-only `dev-*` codes. Rust guests forward the referrer
  with `trailbase_guest_common::apps_in_toss_login::normalize_login_referrer`.
- When an app tracks an auth state such as `disabled`, enforce it in custom WASM
  endpoints and in bootstrap alias handling too.
- mTLS certificates are mounted only into the proxy container.
- Never commit secrets, production env files, certificates, raw Toss user keys,
  HMACs, sealed values or real logs.
