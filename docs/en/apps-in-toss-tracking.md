# Apps in Toss Upstream Tracking

This repository is a reusable TrailBase integration kit for Apps in Toss
services. It does not vendor the Apps in Toss React Native SDK, Granite runtime,
or TDS packages. Consumer apps own those dependencies and should update them
only after app-level smoke tests.

## Official Upstream Sources

- Release notes: https://developers-apps-in-toss.toss.im/release-note/release-note.md
- LLM index: https://developers-apps-in-toss.toss.im/llms.txt
- React Native tutorial: https://developers-apps-in-toss.toss.im/ai-vibe-coding/tutorials/react-native.md
- React Native reference: https://developers-apps-in-toss.toss.im/documentation/react-native.md
- WebView Client SDK: https://developers-apps-in-toss.toss.im/documentation/sdk.md
- WebView SDK 3.x migration: https://developers-apps-in-toss.toss.im/documentation/integration/sdk-3.x.md
- API overview: https://developers-apps-in-toss.toss.im/documentation/overview.md
- Integration getting started: https://developers-apps-in-toss.toss.im/documentation/integration/getting-started.md
- Server API integration: https://developers-apps-in-toss.toss.im/documentation/integration/server-api.md
- API authentication and mTLS: https://developers-apps-in-toss.toss.im/api/auth.md
- Toss Login API: https://developers-apps-in-toss.toss.im/api/toss-login.md
- In-app purchase API: https://developers-apps-in-toss.toss.im/api/iap.md
- Promotion API: https://developers-apps-in-toss.toss.im/api/promotion.md
- Push and Smart Message API: https://developers-apps-in-toss.toss.im/api/push.md
- Smart Message overview and notification agreement policy: https://developers-apps-in-toss.toss.im/documentation/common/growth/smart-message.md
- Review request guide: https://developers-apps-in-toss.toss.im/documentation/common/growth/review.md
- Review.request SDK: https://developers-apps-in-toss.toss.im/documentation/sdk/domains-api/review/review.request.md
- Promotion.grantReward SDK: https://developers-apps-in-toss.toss.im/documentation/sdk/domains-api/promotion/promotion.grantreward.md
- Promotion operations guide: https://developers-apps-in-toss.toss.im/guide/marketing/promotion.md
- Notification agreement SDK: https://developers-apps-in-toss.toss.im/documentation/sdk/domains-api/notification/notification.requestagreement.md
- Non-game user identity key: https://developers-apps-in-toss.toss.im/documentation/sdk/domains-api/user/user.getanonymouskey.md
- Anonymous user key verification API: https://developers-apps-in-toss.toss.im/api/user-key.md
- IAP subscription guide: https://developers-apps-in-toss.toss.im/documentation/common/monetization/iap/in-app-subscription.md
- TDS React Native docs: https://tossmini-docs.toss.im/tds-react-native/

## Compatibility Policy

- Consumer SDK, Granite, and TDS package versions are app-owned.
- Do not add `@apps-in-toss/framework`, `@granite-js/react-native`, or TDS packages
  to this kit's runtime dependencies just to track upstream.
- The repository root may pin `@apps-in-toss/framework` as a dev dependency for
  lockfile/reference and SDK type validation, but published/private kit packages must keep
  Apps in Toss SDK packages as peer or injected dependencies.
- React Native non-game mini-apps should seed anonymous TrailBase principals from
  the `{ type: "HASH", hash }` result returned by Apps in Toss `getAnonymousKey()`.
- Random local hashes and `createAnonymousHash()` results are local/dev/test
  fallbacks, not production identity seeds.
- Non-game mini-apps must use TDS. TDS is optional for games.
- New React Native mini-apps should use Granite terminology and framework 1.0 or
  newer.
- Apps in Toss SDK 3.x currently applies to WebView projects through
  `@apps-in-toss/web-framework@3.13.0`; it is not an upgrade target for this
  repository's React Native `@apps-in-toss/framework` reference.
- Framework 1.0 and newer should use `@toss/tds-react-native`; legacy framework
  versions used `@toss-design-system/react-native`.
- mTLS API changes affect the proxy and server-side integration surface; review
  Login, IAP, promotion, Smart Message, and notification agreement behavior
  together.
- Functional Smart Message flows that represent a user-requested future alert
  must use the Apps in Toss notification agreement SDK before server dispatch.
  Persist the SDK `templateCode` as the app's functional notification
  `template_code`. The default kit SQL manages the message `templateSetCode`
  and SDK `templateCode` as the same functional notification code.
- `requestNotificationAgreement` is documented for React Native and WebView SDK
  v2.5.0 or newer. Do not enable user-requested functional alert flows on older
  consumer SDK versions.

## Renovate-Tracked Reference Versions

<!-- renovate: datasource=npm depName=@ait-kit/sdk versioning=npm -->
- `ait-kit-sdk`: `0.8.0`

The reviewed SDK 0.8.0 shares one pending anonymous-key lookup per adapter, adds
an opt-in `timeoutMs` that rejects with `SdkError("TIMEOUT")`, and exposes the
WebView adapters from `@ait-kit/sdk/webview`; `/web` and the `createWeb*` names
remain deprecated aliases. SDK 0.7.0 added fresh WebView anonymous
authentication codes. Only that opt-in method requires official WebView SDK
3.6+ and runtime support; the existing adapter peer floor remains 3.4.0. The
private proxy uses api-core and api-client 0.8.0 for single-use server exchange,
with the route pinned to `PROXY_ENDPOINTS.anonAuthCodeExchange`. See
[anonymous identity](anonymous-identity.md) before changing public bootstrap.

<!-- renovate: datasource=npm depName=@apps-in-toss/framework versioning=npm -->
- `apps-in-toss-framework`: `2.10.13`

<!-- renovate: datasource=npm depName=@toss/tds-react-native versioning=npm -->
- `tds-react-native`: `2.0.5`

<!-- renovate: datasource=npm depName=create-granite-app versioning=npm -->
- `create-granite-app`: `1.0.45`

<!-- renovate: datasource=npm depName=@granite-js/react-native versioning=npm -->
- `granite-js-react-native`: `1.0.45`

- `@toss-design-system/react-native`: legacy package name for pre-1.0 framework
  projects. No public npm `latest` metadata was available during the initial
  tracking snapshot, so new apps should not use it as the active reference.

If you edit these Renovate marker blocks or `renovate.json`, validate the
configuration with `bun run renovate:validate`. After an upstream snapshot PR
detects an SDK package change, review the release notes and update the root
reference dependency, lockfile, and these markers in the same follow-up PR. The
snapshot script is intentionally detection-only. `packages-snapshot.json` records
discovered npm versions; these markers record reviewed references. Use
`bun run apps-in-toss:tracking:check` to enforce agreement between the root
`package.json` and English/Korean references. New discoveries are advisory and do
not automatically raise the reviewed version or fail a detection-only PR.

## Latest Reviewed SDK Delta

Reviewed on 2026-12-13: WebView `3.13.0` (through 3.11.0, 3.12.0-3.12.2).
The root development dependency and lockfile use it; the WebView peer floor
`3.4.0` is unchanged. These releases add APIs and deprecate names; none removes
one.

- 3.11.0 adds `Device.getFoldableDisplayInfo` and `Device.subscribeHingeState`
  and moves the WebView bridge to 1.9.0.
- 3.12.0 adds `Transfer.request`, `Transfer.getResult`, `Transfer.bankCodes` and
  `Environment.openAppUpdateDialog`. 3.12.1 and 3.12.2 only follow the CLI.
- 3.13.0 adds `Device.subscribeGyroscope`, `Device.subscribeGravity`,
  `Device.openScanner` and `Screen.setBrightness`/`getBrightness`. It groups ads
  under `Ads` (`Ads.loadFullScreenAd`, `Ads.showFullScreenAd`, banner members)
  and deprecates the functional `loadFullScreenAd`/`showFullScreenAd`, the
  `TossAds` banner names and `GoogleAdMob`; the deprecated names keep working.
  `Environment.isMinVersionSupported` and `getAppsInTossGlobals` become members.
  The kit's full-screen ad binding still calls the functional names, so moving
  it to `Ads` is a later change, not a requirement.

`TossAuth.login` reports a closed consent screen as `LOGIN_NOT_COMPLETED` from
Toss 5.288.0 (`LOGIN_CODE_NOT_EXIST` before it), per the Apps in Toss login
guide. The adapter maps both to `USER_CANCELED` and keeps SDK codes in
`providerCode`.

Reviewed on 2026-11-12: WebView `3.10.0`. RN `2.10.13` and Granite reference
packages `1.0.45` are still the latest published versions and are unchanged
since the 2026-10-29 review. Root development dependencies and the lockfile use
the reviewed SDKs; RN minimum `2.10.10` and WebView peer floor `3.4.0` are
unchanged.

WebView 3.10.0 makes the `granite.config` `brand` setting optional and
deprecated. Existing `primaryColor` values are kept; when the setting is
omitted, the build metadata falls back to Toss blue (`#3182F6`) for older hosts.
It adds `NavigationBar.addAccessoryButton`, `removeAccessoryButton`, and
`subscribeAccessoryButton`, and deprecates `tdsEvent`, the `partner`
accessory-button object, and the `id`/`title` fields of
`navigationBar.initialAccessoryButton` in favor of `accessibilityLabel`.
Deprecated calls keep working. The kit adapters use none of these APIs, so no
adapter change is needed.

WebView 3.9.0 fixed completed/refunded order pagination and reports rejected
product-grant callbacks as failures with a single `onError` notification.
The 3.6+ anonymous auth-code API remains opt-in and needs runtime support.
Consumer apps must test pagination, purchase restoration, grant failures,
anonymous bootstrap, and any navigation-bar accessory buttons on devices before
adopting these versions.

The repository reference has been reviewed through `@apps-in-toss/framework`
`2.10.13`.

- `2.10.11`: Refreshes the RN reference for runtime diagnostics and validates the full RN adapter tests and current/minimum type fixtures. The minimum remains `2.10.10`; consumers still need their own device checks.

- `@ait-kit/sdk` `0.4.0`: Adds the shared RN and Web review request and direct
  promotion adapter contracts. This is the historical 0.4.0 adoption; the current
  pin is 0.7.0. Consumer
  Apps in Toss SDK versions remain app-owned and require their own smoke tests.

- `2.8.0`: Added non-game navigation bar theme settings.
- `2.9.0`: Added the `ait deploy --timeout` option for app bundle deployment.
- `2.9.2`: Game apps now show an exit confirmation modal when the Toss app
  navigation bar X button is pressed. Non-game apps still exit directly.
- `2.10.1`: Refreshes the tracked Apps in Toss reference package family for
  metadata validation. Consumer apps should review upstream SDK notes and run
  app-level smoke tests before adopting it.
- `2.10.4`: Refreshes the tracked Apps in Toss framework reference and Granite
  package family for metadata validation. No shared kit API change is required.
- `2.10.5`: Fixes bottom-screen touch handling when the navigation bar uses
  transparent mode.
- `2.10.6`: Fixes intermittent WebView flickering around bottom sheets.
- `2.10.7`: Fixes an intermittent iOS white screen for heavy Toss users opening
  WebView mini-apps.
- `2.10.8`: Aligns React Native mini-app banner image presentation with the
  WebView banner specification.

- `2.10.10`: Refreshes the RN reference and validates injected adapters against
  installed SDK types with `bun run packages:typecheck`. The installed SDK includes
  subscription purchase and status APIs; consuming them is a separate feature change.
- `2.10.10` minimum adoption: `@ait-kit/sdk` 0.3.0 declares
  `@apps-in-toss/framework@>=2.10.10` as its peer floor, so the kit's RN peer
  bound and the exact minimum-fixture alias moved from `2.5.0` to `2.10.10`
  together. Default-loader delegation paths (login, anonymous key, ad load,
  IAP purchases and pending orders, web identity/storage/share) are covered by
  `packages/ait-rn/test/default-loader.test.ts` and
  `packages/ait-web/test/default-loader.test.ts` against the mocked official
  module; real Toss app verification remains a consumer responsibility.

The July 2026 API update allows anonymous recipients for promotion and Smart
Message APIs. The kit now includes anonymous-key verification, private identity
storage, typed message recipients, and anonymous promotion adapter support; see
[Verified Anonymous Identity](anonymous-identity.md) for migrations and consent
requirements. Public responses and logs must not contain raw identifiers.

This reference refresh does not change the TrailBase minimum server policy. Consumer apps should
still run app-level smoke tests before raising their own supported Apps in Toss
SDK/runtime policy.

## Doc Watch Outputs

The `Apps in Toss doc watch` workflow writes upstream snapshots to:

- `data/upstream/apps-in-toss/docs-snapshot.md`
- `data/upstream/apps-in-toss/docs-snapshot.json`
- `data/upstream/apps-in-toss/packages-snapshot.md`
- `data/upstream/apps-in-toss/packages-snapshot.json`

Document hashes and npm discovery are saved independently. If either collection
fails, its last valid snapshot is retained while the successful collection is
saved. The workflow can open the resulting PR and still reports the collection
failure. Identical results preserve their previous fetched timestamp.

The snapshots store document hashes and npm reference package metadata. It does
not copy full upstream documents into this repository. The snapshot command
rejects empty responses, GitBook `Page Not Found` documents returned with HTTP
200, and responses that do not contain the expected document marker.

The workflow currently reuses `TRAILBASE_RELEASE_WATCH_TOKEN` as the upstream
watch PR token. That token must be able to push branches and open pull requests
for this repository so generated PRs trigger downstream `pull_request` checks.

## Review Checklist When Apps in Toss Changes

- Check release notes for React Native SDK 2.x and Granite changes.
- Review WebView SDK 3.x migration separately; do not apply its config or
  package changes to React Native consumers.
- Check whether React Native, React, or Toss app minimum versions changed.
- Check mTLS API integration process changes before modifying proxy behavior.
- Review Toss Login, IAP, promotion, and Smart Message docs for request/response
  or permission changes.
- Review `requestNotificationAgreement` and Smart Message intro docs for
  functional-message consent requirements before updating message templates.
- Review TDS package guidance before updating non-game app templates.
- Run consumer app smoke tests before raising any app-supported SDK/runtime
  version policy.

## RN SDK Compatibility Matrix

CI compiles the actual kit adapter/client sources and type contracts against both
the reviewed SDK pin and the declared minimum `@apps-in-toss/framework@2.10.10`.
The minimum package is an exact development-only npm alias; `tsconfig.sdk-min.json`
redirects SDK imports during that typecheck. `check-sdk-minimum.mjs` verifies the
installed fixture, peer lower bound and mapping so the check cannot silently turn
into another latest-version test. Renovate leaves this lower-bound fixture fixed.

Run `bun run packages:typecheck` and `bun run packages:typecheck:minimum`. Update the
fixture together with the peer support policy when intentionally raising the minimum.
The alias is not a runtime SDK dependency. Passing both compilers demonstrates type
compatibility at the two tested versions; retain per-method availability guards and
real-device checks for the APIs a consumer enables. This does not prove every
intermediate version, device or native feature is available.

- `@ait-kit/sdk` `0.5.1`: Adds explicit React Native export conditions; consumer-side package export patches can be removed after upgrading.
