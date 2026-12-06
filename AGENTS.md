# Agent Guide

A reusable kit for Apps in Toss services backed by TrailBase. Consumer apps
vendor it as a git submodule and own whatever they copy from `templates/`.

Before you finish, run `bun run policy:check` and the tests for what you
touched. A failing check states its rule. `CONTRIBUTING.md` lists the
conventions no check can see.

## Safety

- Never commit certificates, keys, proxy tokens, promotion codes, app or HMAC
  secrets, encryption keys, production env files or real logs.
- A raw Toss `userKey` stays inside the proxy response and the identity-linking
  boundary. Never log, persist or echo it, and never expose it, its HMAC or its
  sealed value in public Record API views, audit metadata or user-visible
  responses. Look up by `toss_user_key_hmac`; store the AES-GCM
  `toss_user_key_sealed` only when reversible access is needed.
- `referrer=SANDBOX` is a real SDK login, not a stub: exchange its code through
  the proxy. Local stubs need explicit stub mode or simulator-only `dev-*`
  codes. Rust guests forward the referrer with
  `trailbase_guest_common::apps_in_toss_login::normalize_login_referrer`.
- Public WebView anonymous bootstrap exchanges a fresh SDK 3.6+ code with
  `trailbase_guest_common::anonymous_identity::exchange_anonymous_auth_code`
  through the private proxy. Never fall back to a client hash, and never retry a
  consumed code.
- Never pass an anonymous identity where a Toss Login user key is expected; for
  promotions, use the `PromotionRecipient` payload builders.
- The mTLS proxy has no public ingress. Only the proxy container mounts
  `/run/mtls`; TrailBase sees only `MTLS_PROXY_URL` and `MTLS_PROXY_TOKEN`.
