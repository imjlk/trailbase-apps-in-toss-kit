# WebView SDK 3 adapters

## Separately consented user data

`adapter.getConsentedData({ consentedUserDataKey, shouldRequestAgreementWhenUserDeclined? })`
wraps `User.getConsentedData`. Call it only from an explicit user action after
configuring a console consent purpose. Toss Login is not required. A missing or
unsupported capability returns `UNSUPPORTED`; provider errors become redacted
`SDK_ERROR` errors without retries. Repeat consent prompts default to false.

Missing fields remain missing. The adapter does not cache responses or persist
personal data. Consumers own field minimization, decline/fallback UX, withdrawal
callbacks and retention. Do not log the response or treat it as identity proof.
See the [official user-information guide](https://developers-apps-in-toss.toss.im/guide/authentication/user-info).

## Setup

`@trailbase-apps-in-toss-kit/ait-web` is a source-consumed WebView adapter for
`@apps-in-toss/web-framework >=3.4.0 <4`. The consumer owns that SDK dependency.
The kit installs 3.13.0 only for development type/bundle verification. Existing RN
consumers can keep using `ait-rn` and `@apps-in-toss/framework` 2.x, but `ait-rn` is
in maintenance mode; see [RN to WebView migration](webview-migration.md).

For anonymous caller authentication, `ait.createAnonymousKeyAuthCode()` delegates
to `@ait-kit/sdk` 0.8.0 and requires official WebView SDK 3.6+ at runtime. Existing
methods retain the 3.4.0 peer floor. Send the single-use code immediately to your
backend; do not persist it or fall back to `anonymousHash()` for authentication.
See [anonymous identity](anonymous-identity.md) for the private proxy/Rust exchange.

```ts
import { createAppsInTossWebAdapter } from '@trailbase-apps-in-toss-kit/ait-web';
const ait = createAppsInTossWebAdapter({ appKey: 'my-app' });
const login = await ait.login();
// Exchange login.authorizationCode and its unchanged DEFAULT/SANDBOX referrer
// through your authenticated backend flow. Never treat SANDBOX as a local stub.
```

The factory lazily loads current `TossAuth`, `User`, `Storage`, `Notification`,
`IAP` and `Share` namespaces. Merely importing/creating it does not load the SDK.
Methods with `isSupported()` are checked before native invocation; missing or
unsupported methods reject with `WebAdapterError`. SDK failures produce controlled
codes without raw response/error data. There is no automatic browser mock or
production fallback. Consumers may supply their own real SDK loader; tests may
supply an explicit fixture loader.

## Submodule installation and SDK ownership

Initialize the pinned submodule before installing the consumer's dependencies:

```sh
git submodule update --init --recursive
```

When consuming these source packages with Bun, merge the selected packages into
the consumer's workspace configuration. This resolves `ait-web`'s internal
`workspace:*` peer locally; a `file:` dependency alone does not register that peer.
For example (keep the consumer's other dependencies and workspace entries):

```json
{
  "private": true,
  "workspaces": [
    "vendor/trailbase-apps-in-toss-kit/packages/ait-web",
    "vendor/trailbase-apps-in-toss-kit/packages/ait-core",
    "vendor/trailbase-apps-in-toss-kit/packages/trailbase-client"
  ],
  "dependencies": {
    "@apps-in-toss/web-framework": "3.13.0",
    "@trailbase-apps-in-toss-kit/ait-web": "workspace:*",
    "@trailbase-apps-in-toss-kit/trailbase-client": "workspace:*"
  }
}
```

Install and commit the consumer lockfile, then use frozen installs. Native Windows
consumers can use `bun install --linker hoisted` to avoid isolated-store path limits.
The kit's own dependencies use `bun run deps:install` from the kit checkout. Trust
each new checkout's reviewed mise config and install its tools before validation.

If kit development dependencies are installed inside the submodule, its default
loader can resolve the kit's SDK version rather than the consumer's selected SDK. Put
the loader in the consumer's module so the code-authentication flow selects the
consumer-owned SDK 3.6+:

```ts
import { createAppsInTossWebAdapter } from '@trailbase-apps-in-toss-kit/ait-web';
const ait = createAppsInTossWebAdapter({
  appKey: 'my-app',
  loadSdk: () => import('@apps-in-toss/web-framework'),
});
```

The 3.4.0 peer floor remains for existing APIs. This loader does not add runtime
support to an older Toss app, and unavailable code issuance must not fall back
to a client hash or fabricated code.

## Execute the minified consumer flow

A clean Windows consumer exposed a Bun 1.4.2 minification error in a fixture
loader that used `const sdk = await import(...)` followed by both `...sdk` and
nested `...sdk.User` spreads. The emitted code referenced an undefined variable,
and the adapter correctly reported a controlled `UNSUPPORTED` error. For explicit
SDK test overrides, destructure before spreading instead:

```ts
const { User, ...sdk } = await import('@apps-in-toss/web-framework');
return { ...sdk, User: { ...User, createAnonymousKeyAuthCode: issueFixtureCode } };
```

`issueFixtureCode` belongs only to an explicit synthetic test. Production uses
the real consumer-owned SDK loader shown above. Do not log codes/raw identities
or weaken the adapter's sanitized errors to diagnose a bundling failure.

`bun test packages/ait-web` now compiles a consumer with browser minification,
with and without chunk splitting, and executes its generated ESM. It verifies
lazy loading, fresh code issuance, shared namespace loading, no retries/hash
fallback on failure and controlled errors. This caught the failing spread form;
successful compilation or source-level tests alone did not. In each consumer,
also exercise its actual minified entrypoint's first login from a clean session,
then test account switching, reload and server restart. Existing tokens can hide
a broken bootstrap path. Synthetic fixture execution does not establish native
WebView/device support or real certificate/provider readiness.

## Sessions and SDK Storage

`ait.storage` implements the shared `KeyValueStorage` contract. Keys are prefixed
with `${appKey}.`; `getItem('appSession')` uses `my-app.appSession`. Existing SDK
Storage values under the same keys remain accessible. It never reads or copies
browser localStorage. Use it with the shared TrailBase session stores and
[session lifecycle](session-lifecycle.md) coordinator. Separate each app's keys,
clear account-scoped caches on account changes, and authenticate the current SDK
identity before reusing a stored session. Creating an adapter does not validate an
old session or automatically link/reassign accounts.

`anonymousHash()` uses `User.getAnonymousKey` and preserves/adds the `ait:` namespace.
Legacy proxy verification checks that key's validity only, not caller ownership;
public authentication requires the fresh code exchange described above. It never
invents a dev identity. `login()` preserves the one-time SDK
result so the backend can complete the real login exchange.

A consent screen closed without agreeing rejects `login()` with `USER_CANCELED`
(SDK `LOGIN_NOT_COMPLETED` from Toss 5.288.0, `LOGIN_CODE_NOT_EXIST` before it);
other failures stay `SDK_ERROR`. Every adapter error keeps the SDK's own code in
`providerCode` when it is an uppercase identifier (for example
`LOGIN_NETWORK_ERROR` or `APP_BRIDGE_THROTTLED`), so a consumer can tell a
cancellation from a network or server failure. SDK messages are never kept, and
the error `message` stays a technical string: show players your own copy.

## Agreements and purchases

`requestNotificationAgreement(templateCode)` returns the SDK result, `OPTED_IN` or
`OPTED_OUT`, `source: 'apps_in_toss_sdk'` and both `templateCode`/`template_code`.
A rejection is never opt-in. Persist the actual functional template agreement on
the backend before sending a future alert; the proxy does not obtain consent.

```ts
const result = await ait.purchase({
  sku: 'coin-pack',
  processProductGrant: async ({ orderId }) => {
    // Verify owner, SKU and provider status, then grant exactly once on the server.
    return (await backend.verifyAndGrant(orderId)).granted === true;
  },
});
```

`subscribe` accepts the same mandatory backend callback plus `offerId`; its callback
also preserves `subscriptionId` when provided. Only literal `true` acknowledges the
callback; thrown/rejected callbacks return false. SDK success events are UI results,
not server proof of payment or entitlement. Keep IAP's private verification ledger
authoritative. Event APIs clean up once, including synchronous callbacks and timeout.
The default event timeout is 120 seconds (configurable up to 10 minutes). Timeout
or closing a client listener cannot cancel an already-created/paid order or an
in-flight backend grant. Reconcile its original order ID before another purchase.

`getPendingOrders`, `getProducts`, `getSubscriptionInfo` and `completeProductGrant`
preserve SDK responses, including future statuses and a false completion response.
Call completion only after a durable backend grant. Use existing IAP recovery
contracts to reconcile unknown/pending orders; never infer entitlement from a
subscription query alone. A lost response must not allocate a new transaction identity.

To restore pending orders, use `createAppsInTossIapRestoreBridge()` from `ait-web/iap`.
It runs the same loop as the RN bridge's `restorePendingOrders`, with the same options,
results and error codes. It lists SDK 3 pending orders and calls your backend grant
for each order with `source: "restore"`. It acknowledges an order with
`completeProductGrant` only after that grant succeeded. A failed or timed-out grant
leaves the order pending for the next restore. Pass `completeAfterGrant: false` to
acknowledge orders later yourself.

```ts
import {
  createAppsInTossIapGrantClient,
  createAppsInTossIapRestoreBridge,
} from '@trailbase-apps-in-toss-kit/ait-web/iap';

const grants = createAppsInTossIapGrantClient({
  endpoints: { grantEndpoint: '/api/app/v1/iap/grant', completeEndpoint: '/api/app/v1/iap/complete', pendingEndpoint: '/api/app/v1/iap/pending' },
  getAuthHeaders,
});
const restore = createAppsInTossIapRestoreBridge({ loadSdk: () => import('@apps-in-toss/web-framework') });
const { restored, failed } = await restore.restorePendingOrders({
  processProductGrant: ({ orderId, sku, source }) => grants.grant({ orderId, sku, source }),
});
```

`createShareLink` accepts an `intoss://` path and `share` opens a share sheet. A
resolved share sheet is not evidence of sharing and does not issue a reward. For ads, use the full-screen and DOM banner adapters below and
connect only app-owned credits to [server reward attempts](app-rewards.md), with
explicit server policies. The legacy `contactsViral` reward integration has
been retired. This adapter does not wrap every SDK feature.

## Consumer migration and verification

Follow the official [SDK 3 migration guide](https://developers-apps-in-toss.toss.im/documentation/integration/sdk-3.x)
for `apps-in-toss.config.ts`, build scripts and Devtools. The current guide requires
SDK 3.1.1 or later when retaining SDK 2 browser localStorage data: SDK 3.0.0–3.1.0
used a different origin. This kit does not migrate or copy storage. After releasing
an SDK 3 bundle, rollback to SDK 2 is unsupported.

Confirm CORS against the actual console bundle origin. The current
[release/test notice](https://developers-apps-in-toss.toss.im/guide/operation/toss)
uses `apps.tossmini.com`/`private-apps.tossmini.com` for SDK 3.1.1+ and SDK 1/2,
while SDK 3.0.0–3.1.0 used `web`/`private-web`. The generic migration guide's
CORS section still lists the older family. Prefer the version-specific notice
and observed origin, with explicit app origins rather than wildcards. RN is
not a WebView CORS test target. See [device diagnostics](device-diagnostics.md).

Run `bun test packages/ait-web`, both `packages:typecheck` commands and a browser
bundle. The tests use explicit SDK fixtures and cover cleanup, unavailable methods,
failed grants, unchanged sandbox login, identity normalization and false/pending
outcomes. Browser compilation verifies the adapter imports no RN runtime; it does
not establish real-device login, payment, notification or ad eligibility. Perform
console QR/device checks before a consumer rollout.

Login preserves future string referrers as well as DEFAULT/SANDBOX. Purchase results require a usable original order ID (including an order_id compatibility alias); other native result metadata is preserved. A missing SDK disposer is tolerated, and supplied disposers are called once.

Purchase/subscription completion waits for both a valid success event and literal-true backend grant for the same order, in either arrival order. Repeated native grant callbacks for that order share one in-flight result. A timeout prevents new late grant callbacks from starting; already-running backend work still requires reconciliation.

## Shared helpers for RN-to-WebView migration

Register `packages/ait-core` in the consumer's Bun workspaces when updating to
this kit revision, including consumers that keep using `ait-rn`. Both adapters
now depend on that source workspace. Keep `trailbase-client` registered too and
regenerate the consumer lockfile. Existing RN imports and runtime behavior remain
supported; a submodule pointer update alone does not add the new workspace.

`ait-core` contains the platform-neutral full-screen lifecycle, ad skip receipt
controller, JSON atom, analytics router/queue and engagement helpers. Consumers
should import through `ait-rn` or `ait-web`; neither runtime loads the other SDK.
These WebView subpaths are now available:

| Import | Purpose |
| --- | --- |
| `ait-web/ads` | Full-screen lifecycle, `createWebViewBannerAds` DOM adapter, inline placeholder policy and the runtime helpers `ait-rn/ads` also re-exports |
| `ait-web/ad-skip` | Persistent request IDs, receipt reconciliation and once-only local effects |
| `ait-web/storage` | JSON atoms, verbatim-key SDK Storage bridge and `createAppsInTossWebSessionStorage`, which clears stored sessions when the Toss account changed |
| `ait-web/analytics` | TrailBase sink/router plus SDK 3 `Analytics.log` dispatch |
| `ait-web/back-navigation` | One `backEvent` subscription and the policy for what a Back press does; see [Back navigation](#back-navigation) |
| `ait-web/diagnostics` | Opt-in read-only runtime snapshot with the same schema as RN |
| `ait-web/engagement` | Referrer normalization, visibility-based exposure and shared engagement helpers |
| `ait-web/notifications` | Functional message backend client and agreement result normalization |
| `ait-web/iap` | Backend grant client, the shared IAP error class and the pending-order restore bridge |
| `ait-web/promotion` | Promotion campaign claim and status backend clients |
| `ait-web/runtime` | Environment, platform, Toss app version, network and minimum-version checks |
| `ait-web/share` | Share-link bridge on SDK 3 plus deep-link, OG image and message helpers |
| `ait-web/shopping` | Shopping link validation and a single-flight open bridge (inject SDK 3 `openURL`) |

`ait-web/runtime` reads the SDK 3 `Environment` and `Device` namespaces instead of the
deprecated top-level getters. Outside the Toss app, or when any read fails, the
environment is `unknown`, never production.

Read stored sessions through `createAppsInTossWebSessionStorage`, not plain
`ait.storage`. It keeps the RN account check: a session read compares the
anonymous hash on the device with the current Toss account and, when they
differ, clears both sessions and returns null. Pass `sessions.storage` and its
keys to the trailbase-client session manager. A session saved before any
account is recorded, such as `adoptAppSession` on a first launch, records the
current account first so the next read keeps it. An account lookup that does
not answer within 10 seconds fails: a read rejects without recording an account
or clearing a session, so treat it as no stored session, and a save rejects
without writing while later writes, such as a logout clear, still run. Until a
read confirms the account in the current app process, for example after a
failed read, a session save checks the account first and replaces another
account's stored hash, so the previous account cannot restore that session.
`revalidateAnonymousHash:
false` trusts the stored account like the RN default and does not isolate
accounts. The hash only detects an account change; authentication still
exchanges a fresh code.

```ts
import { createAppsInTossWebAdapter } from '@trailbase-apps-in-toss-kit/ait-web';
import { createAppsInTossWebSessionStorage } from '@trailbase-apps-in-toss-kit/ait-web/storage';

const ait = createAppsInTossWebAdapter({ appKey, loadSdk: () => import('@apps-in-toss/web-framework') });
const sessions = createAppsInTossWebSessionStorage({
  storage: ait.storage,
  resolveAnonymousHash: ait.anonymousHash,
});
```

```ts
import { createAppsInTossFullScreenAdBridge } from '@trailbase-apps-in-toss-kit/ait-web/ads';
import { createAppsInTossSdkStorageBridge, createPersistentJsonAtom } from '@trailbase-apps-in-toss-kit/ait-web/storage';

const ads = createAppsInTossFullScreenAdBridge({
  loadSdk: () => import('@apps-in-toss/web-framework'),
  showTimeoutMs: 120_000,
});
const storage = createAppsInTossSdkStorageBridge({
  framework: async () => ({ available: true, module: await import('@apps-in-toss/web-framework') }),
});
const saved = createPersistentJsonAtom({ storage, key: 'my-app.saved', fallback: [] });
```

The raw bridge uses the key exactly as passed. By contrast, `ait.storage` prefixes
`${appKey}.`; use one convention consistently to avoid double-prefixing existing
keys. Native-to-WebView access to historical SDK Storage still needs device
verification; this helper does not copy browser localStorage or authenticate a
stored account.

The full-screen bridge preserves the existing opening/completion distinction:
visibility ends the opening timeout; progress renews the separate completion
recovery deadline (10 minutes by default). Rewarded completion requires the SDK
reward event. A dismissal or a skip ticket never creates an impression/reward.
For interstitials, the existing impression/duration fallback is unchanged.

`createWebViewBannerAds` delegates to `@ait-kit/sdk`'s DOM adapter. Share an adapter
instance, attach only when the consumer's slot is visible, and destroy its handle
on unmount. The kit does not mount a UI component or automatically refresh banners.

SDK 3 has no RN `Analytics.init` logger hook. The WebView config dispatches mapped
events through `Analytics.log`: `press` becomes `click`, `custom`/`area` become
`event`, and screen/impression keep their type. Only sanitized scalar params are
sent to the SDK; nested payloads remain available to the TrailBase detail sink.
Supply an explicit `mapEvent`; an unmapped event is not sent. Bootstrap allowlists
and the collection-off switch apply to both sinks. Direct SDK logging outside the
router is not mirrored. Runtime telemetry does not report monetary ad revenue;
consumer revenue reports must join console revenue by date/ad group and preserve
missing reports as missing values.

Kit validation executes minified browser output with and without splitting. It
covers fresh-code auth, legacy storage keys, rewarded callbacks, lost skip-ticket
responses/restart reconciliation and experiment dimensions in analytics, while
rejecting transitive RN SDK/Granite imports. RN regression and minimum-SDK type
checks run alongside these tests. Consumer migration still owns React DOM screens,
routing, safe areas, visibility/back handlers, SDK 3 config/build and explicit CORS.
After rollout, verify arm assignment, ad completion and skip use in the consumer's
SQL reports, then reconcile each arm's console revenue report. No experiment or
attendance policy changes are made by these helpers.

### Purchase cancellation

A store `USER_CANCELED` error before a grant starts rejects `purchase()` or
`subscribe()` with `WebAdapterError.code === "USER_CANCELED"` and releases the
subscription immediately. Consumers can clear their pending UI while retaining
the displayed product and price. Errors after a grant starts continue to use
the recovery path. The callback timeout remains a fallback for missing SDK
callbacks and does not control when the native purchase page closes.

## Back navigation

A WebView app that does not listen to `backEvent` gets the SDK's default: Back
walks the WebView history and closes the app when there is none. Keep that
default when it already does what the launch checklist asks. Navigation history
still belongs to the app, as described for
[React Native](client-adapters.md#react-native-screen-history-and-back-navigation):
an interceptor is not a substitute for a missing history entry.

The default cannot express three things, and each one is a common review
finding:

- **Something is open on top of the screen.** A sheet or dialog is not a
  history entry. Android's system Back may close a `<dialog>` through the
  browser, but the navigation-bar back button does not, so it appears dead.
- **The first screen must close the app.** With a tab bar, every tab visit adds
  a history entry, so Back on the first screen replays tabs instead of closing.
- **A listener that returns without acting.** Once the app listens, Toss stops
  handling the press itself. A handler with an early return leaves no outcome.

`createAppsInTossBackNavigation` covers these with one subscription for the
life of the app. Every press ends in exactly one step:

| Step | When | Effect |
| --- | --- | --- |
| `overlay` | `dismissOverlay()` closed something | Nothing else moves |
| `exit` | The path is a `rootPaths` entry, or an inner screen with no earlier screen (opened from a deep link) | `closeView()` |
| `root` | The path is a `siblingPaths` entry | `goToRoot()` |
| `back` | Any other screen with an earlier screen | `goBack()` |

```ts
import { createAppsInTossBackNavigation } from "@trailbase-apps-in-toss-kit/ait-web/back-navigation";

const back = createAppsInTossBackNavigation({
  rootPaths: ["/"],
  siblingPaths: ["/topics", "/ranking", "/activity"],
  currentPath: () => router.state.location.pathname,
  canGoBack: () => router.history.canGoBack(),
  goBack: () => router.history.back(),
  goToRoot: () => router.navigate({ to: "/", replace: true }),
});

const stop = await back.start(); // once, at app start
router.subscribe("onResolved", () => void back.syncSwipeBack());
```

- `dismissOverlay` defaults to `dismissTopDialog`, which sends the top open
  `<dialog>` a `cancel` event (as Escape does) and closes it if its owner did
  not. Pass your own function when sheets are not `<dialog>` elements; return
  `true` only when something actually closed.
- `syncSwipeBack` turns the iOS edge swipe, which closes the app, on for
  `rootPaths` only. It does nothing on SDK versions without the setting.
- Subscribe once. Re-subscribing on every route change leaves moments without a
  listener, where the SDK default handles the press instead.
- If the router or `dismissOverlay` throws, the press closes the app rather than
  doing nothing. Return the router's promise from `goBack` and `goToRoot` (do not
  discard it with `void`): a navigation that rejects later closes the app too.
- `dismissTopDialog` treats the dialog that holds focus as the one on top, then
  falls back to document order. The browser does not expose the real stacking
  order, so pass your own `dismissOverlay` if dialogs can stack differently.
- The function `start()` resolves to is safe to call more than once and never
  removes a subscription that was started after it.
- `press(exit)` runs the same decision without the SDK, for tests and for local
  preview tools that have no Toss shell.

Do not show a back control of your own on screens where the navigation bar
shows its back button; the launch checklist rejects both being visible at once.
The policy and its types (`resolveBackStep`, `BackStep`) are platform-neutral
and live in `ait-core/back-navigation`.

Before resubmitting, reproduce on the submitted bundle: the navigation-bar back
button, Android system Back and the iOS edge swipe, each on the first screen,
on a tab, on an inner screen, with a sheet open, and after opening the app from
a deep link. A passing unit test of the policy does not establish that.
