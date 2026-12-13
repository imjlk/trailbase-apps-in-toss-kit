---
npm/@trailbase-apps-in-toss-kit/ait-web: minor
---

`login()` now rejects with `USER_CANCELED` when the player closes the Toss Login consent screen without agreeing (SDK `LOGIN_NOT_COMPLETED` from Toss 5.288.0, `LOGIN_CODE_NOT_EXIST` before it). Other login failures stay `SDK_ERROR`. Every `WebAdapterError` also carries `providerCode`, the SDK's own error code when it is an uppercase identifier such as `LOGIN_NETWORK_ERROR` or `APP_BRIDGE_THROTTLED`; free-text SDK messages are still dropped. Before this, every login failure was a bare `SDK_ERROR`, so a consumer could not tell a cancellation from a real failure.

Consumers that treat `SDK_ERROR` from `login()` as the cancel path should also handle `USER_CANCELED`. The error `message` is unchanged and remains a technical string; show players your own copy.

The kit's development reference for `@apps-in-toss/web-framework` moves from 3.10.0 to 3.13.0. The peer range (`>=3.4.0 <4`) is unchanged.
