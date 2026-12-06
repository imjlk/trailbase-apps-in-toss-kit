# Agent Guide

A reusable kit for Apps in Toss services backed by TrailBase. Consumer apps
vendor it as a git submodule, usually at `vendor/trailbase-apps-in-toss-kit`.
They use the Rust crates through path dependencies, and they copy what they need
from `templates/` into their own repo. Those copies belong to the consumer app,
and a submodule bump never updates them.

## Checks

`bun run policy:check` and CI enforce en/ko doc parity, contract route paths,
changesets for shipped source, the `ait-rn` freeze, version pins, and scans for
consumer names and secrets. When a check fails, its message states the rule.
Run the tests for what you touched. For Cargo, use `scripts/cargo-local.mjs`
(see `docs/en/build-cache.md`; its default target is per checkout), and never
clean a target while another build is running.

## Judgment

- New client work goes in `packages/ait-web`, and shared logic in
  `packages/ait-core`. `ait-rn` takes only bug, security, SDK 2.x compatibility
  and migration fixes.
- To add or rename a proxy route, change `fixtures/contracts/apps-in-toss.v1.json`
  first. Then update the Rust guest, the proxy and `@ait-kit/api-client`
  together.
- Keep Toss API paths and certificate default paths as code constants. Runtime
  env covers only the mode, the token, the upstream URL, certificate overrides
  and secrets that really differ per deployment.
- Keep changeset bodies user-facing. Note migrations, env vars, image tags, smoke
  tests and rollout steps when operators need them. Do not run `sampo release`
  on a feature branch.
- Never raise the kit's minimum supported TrailBase server automatically. Keep
  `scripts/check-trailbase-version-policy.mjs` advisory for consumers.
- Refer to consumer apps generically. The ignored `.local-consumers.md` holds
  local checkout paths. Make kit changes in this repo and push them, then bump
  each consumer's submodule pointer.
- For Apps in Toss SDK or API questions (Login, IAP, Promotion, Smart Message,
  `requestNotificationAgreement`, Granite, TDS, review policy), use the Apps in
  Toss docs tooling with short Korean queries. This repo is not the source of
  truth for them. For TrailBase schema, ACL, WASM, deployment or proxy work, see
  `skills/trailbase-ops`.

## Safety

- Never commit certificates, keys, proxy tokens, promotion codes, app or HMAC
  secrets, encryption keys, production env files or real logs.
- A raw Toss `userKey` stays inside the proxy response and the identity-linking
  boundary. Never log it, persist it, echo it, or expose it, its HMAC or its
  sealed value in public Record API views, audit metadata or user-visible
  responses. Store `toss_user_key_hmac` for lookups, and store the AES-GCM
  `toss_user_key_sealed` only when reversible access is needed.
- `referrer=SANDBOX` is a real SDK login, not a stub. Exchange its code through
  the proxy. Local stubs need explicit stub mode or simulator-only `dev-*`
  codes. Rust guests forward the referrer with
  `trailbase_guest_common::apps_in_toss_login::normalize_login_referrer`.
- Public WebView anonymous bootstrap exchanges a fresh SDK 3.6+ code with
  `trailbase_guest_common::anonymous_identity::exchange_anonymous_auth_code`
  through the private proxy. Never fall back to a client hash, and never retry a
  consumed code.
- Never pass an anonymous identity where a Toss Login user key is expected. For
  promotions, use the `PromotionRecipient` payload builders.
- The mTLS proxy is an internal outbound client and has no public ingress. Its
  image may be public, but the running instance stays on the private network.
  Only the proxy container mounts `/run/mtls`. TrailBase sees only
  `MTLS_PROXY_URL` and `MTLS_PROXY_TOKEN`.
