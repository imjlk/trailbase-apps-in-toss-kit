# WebView SDK 3 어댑터

## 별도 동의 기반 사용자 정보

`adapter.getConsentedData({ consentedUserDataKey, shouldRequestAgreementWhenUserDeclined? })`는
`User.getConsentedData`를 감쌉니다. 콘솔에 동의 목적을 등록한 뒤 사용자의 명시적인
동작에서만 호출하며 토스 로그인은 필요하지 않습니다. 기능이 없거나 지원되지 않으면
`UNSUPPORTED`, 제공자 오류는 민감정보 없이 `SDK_ERROR`로 반환하고 재시도하지 않습니다.
동의 재요청 옵션의 기본값은 false입니다.

누락된 필드는 그대로 두며 응답을 캐시하거나 개인정보를 저장하지 않습니다. 최소 수집,
거절·대체 입력 UX, 철회 콜백과 보관 기간은 소비자가 관리합니다. 응답을 로그로 남기거나
본인확인 증거로 취급하지 마세요.
[공식 사용자 정보 가이드](https://developers-apps-in-toss.toss.im/guide/authentication/user-info)를 확인하세요.

## 설정

`@trailbase-apps-in-toss-kit/ait-web`은 `@apps-in-toss/web-framework >=3.4.0 <4`용
소스 소비형 WebView 어댑터입니다. SDK 의존성은 소비 앱이 소유하고 kit은 개발용 타입·번들
검증에만 3.13.0을 설치합니다. 기존 RN 소비 앱은 `ait-rn`과
`@apps-in-toss/framework` 2.x를 계속 쓸 수 있지만 `ait-rn`은 유지보수 모드입니다.
[RN에서 WebView로 마이그레이션](webview-migration.md)을 참고하세요.

익명 호출자 인증용 `ait.createAnonymousKeyAuthCode()`는 `@ait-kit/sdk` 0.8.0에
위임하며 runtime의 공식 WebView SDK 3.6+가 필요합니다. 기존 메서드의 peer 하한은
3.4.0으로 유지합니다. 일회용 코드를 즉시 백엔드에 보내고 저장하거나 인증 실패 시
`anonymousHash()`로 대체하지 마세요. 프록시·Rust 교환은
[익명 식별](anonymous-identity.md)을 참고하세요.

```ts
import { createAppsInTossWebAdapter } from '@trailbase-apps-in-toss-kit/ait-web';
const ait = createAppsInTossWebAdapter({ appKey: 'my-app' });
const login = await ait.login();
// authorizationCode와 원래 DEFAULT/SANDBOX referrer를 백엔드 로그인 흐름으로 교환합니다.
// SANDBOX를 로컬 stub으로 취급하지 않습니다.
```

Factory는 현재 `TossAuth`, `User`, `Storage`, `Notification`, `IAP`, `Share` namespace를
필요할 때 로드합니다. Import나 객체 생성만으로 SDK를 로드하지 않습니다. `isSupported()`가
있는 메서드는 네이티브 호출 전에 검사하며 누락·미지원은 `WebAdapterError`로 거절합니다.
SDK 오류는 원본 응답·오류 데이터 없는 제어된 코드로 전달합니다. 브라우저 자동 mock이나
운영 fallback은 없습니다. 소비 앱은 자체 실제 SDK loader를 주입할 수 있고,
테스트에서는 명시적인 fixture loader를 주입할 수 있습니다.

## 서브모듈 설치와 SDK 소유권

소비 앱 의존성을 설치하기 전에 고정된 서브모듈을 초기화하세요.

```sh
git submodule update --init --recursive
```

Bun으로 소스 패키지를 소비할 때는 사용할 패키지를 소비 앱의 workspace 설정에
추가하세요. `ait-web`의 내부 `workspace:*` peer를 로컬에서 해결하기 위한 설정이며,
`file:` 의존성만으로는 해당 peer가 workspace로 등록되지 않습니다.
예시는 다음과 같습니다. 기존 의존성과 다른 workspace 항목은 유지하세요.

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

소비 앱 lockfile을 생성·커밋한 뒤에는 frozen install을 사용하세요. Windows 네이티브
소비 앱은 `bun install --linker hoisted`로 격리 저장소의 긴 경로 문제를 피할 수 있습니다.
Kit 자체 의존성은 kit checkout에서 `bun run deps:install`로 설치합니다. 새 checkout마다
검토한 mise 설정을 trust하고 도구를 설치한 뒤 검증하세요.

서브모듈 안에 kit 개발 의존성이 설치돼 있으면 기본 loader가 소비 앱의 새 SDK 대신
kit에 설치된 SDK 버전을 찾을 수 있습니다. 코드 인증에 소비 앱 소유 SDK 3.6+를 사용하려면
loader를 소비 앱의 모듈에 두세요.

```ts
import { createAppsInTossWebAdapter } from '@trailbase-apps-in-toss-kit/ait-web';
const ait = createAppsInTossWebAdapter({
  appKey: 'my-app',
  loadSdk: () => import('@apps-in-toss/web-framework'),
});
```

기존 API용 peer 하한은 3.4.0으로 유지합니다. Loader가 구버전 토스 앱에 런타임 지원을
추가하는 것은 아닙니다. 코드 발급이 지원되지 않으면 클라이언트 hash나 가짜 코드로
대체하지 마세요.

## 압축된 소비 앱 흐름 실행

새 Windows 소비 앱에서 Bun 1.4.2의 압축 오류를 재현했습니다. Fixture loader가
`const sdk = await import(...)` 이후 외부 `...sdk`와 내부 `...sdk.User` spread를
함께 쓰면 생성 코드가 정의되지 않은 변수를 참조했고, 어댑터는 제어된 `UNSUPPORTED`
오류를 반환했습니다. 명시적인 SDK 테스트 override에서는 먼저 구조 분해하세요.

```ts
const { User, ...sdk } = await import('@apps-in-toss/web-framework');
return { ...sdk, User: { ...User, createAnonymousKeyAuthCode: issueFixtureCode } };
```

`issueFixtureCode`는 명시적인 합성 테스트 전용입니다. 운영에서는 위의 실제 소비 앱
SDK loader를 사용하세요. 번들 오류를 진단하려고 코드·원본 식별자를 로그에 남기거나
어댑터의 오류 정제 정책을 완화하지 마세요.

`bun test packages/ait-web`은 chunk splitting 유무별로 브라우저용 압축 소비 앱을
빌드하고 생성된 ESM을 실행합니다. 지연 로딩, 매번 새 코드 발급, 공통 namespace 로드,
실패 시 재시도·hash fallback 부재와 제어된 오류를 검증합니다. 이 검사는 실패하는
spread 형태를 잡았지만 컴파일 성공이나 소스 수준 검사만으로는 잡지 못했습니다.
각 소비 앱에서도 세션이 없는 상태의 실제 압축 entrypoint로 첫 로그인을 실행하고,
계정 전환·새로고침·서버 재시작을 검사하세요. 기존 토큰이 bootstrap 오류를 가릴 수
있습니다. 합성 fixture 실행은 네이티브 WebView·실기기 지원이나 실제 인증서·제공자
준비 상태를 증명하지 않습니다.

## 세션과 SDK Storage

`ait.storage`는 공통 `KeyValueStorage` 계약을 구현하며 키에 `${appKey}.`를 붙입니다.
`getItem('appSession')`은 `my-app.appSession`을 읽으므로 같은 키의 기존 SDK Storage 값은
유지됩니다. 브라우저 localStorage를 읽거나 복사하지 않습니다. 공통 TrailBase 세션 저장소와
[세션 생명주기](session-lifecycle.md) coordinator를 함께 사용하세요. 앱별 키를 분리하고
계정 변경 시 계정별 캐시를 비우며, 저장 세션을 재사용하기 전에 현재 SDK 사용자를
인증합니다. 어댑터 생성 자체가 이전 세션 검증·계정 연결·재할당을 수행하지 않습니다.

`anonymousHash()`는 `User.getAnonymousKey`를 사용하며 `ait:` namespace를 유지하거나
추가합니다. 기존 프록시 검증은 키의 유효성만 검사하며 호출자의 소유권을 증명하지 않습니다.
공개 인증에는 위의 새 코드 교환이 필요합니다. 개발 식별자를 만들어 대체하지 않습니다.
`login()`은 서버의 실제 교환에 필요한 SDK 일회성 결과를 유지합니다.

동의하지 않고 약관 화면을 닫으면 `login()`은 `USER_CANCELED`로 거부됩니다(토스 5.288.0부터
SDK `LOGIN_NOT_COMPLETED`, 그 전에는 `LOGIN_CODE_NOT_EXIST`). 그 밖의 실패는 `SDK_ERROR`로
남습니다. 모든 어댑터 오류는 SDK 자체 코드가 대문자 식별자이면 `providerCode`에 보존합니다
(예: `LOGIN_NETWORK_ERROR`, `APP_BRIDGE_THROTTLED`). 그래서 소비 앱이 취소와 네트워크·서버
실패를 구분할 수 있습니다. SDK 메시지는 보존하지 않으며, 오류 `message`는 기술 문자열이므로
이용자에게는 앱의 문구를 보여 주세요.

## 동의와 결제

`requestNotificationAgreement(templateCode)`는 SDK 결과와 `OPTED_IN`/`OPTED_OUT`,
`source: 'apps_in_toss_sdk'`, `templateCode`/`template_code`를 반환합니다. 거절을 동의로
처리하지 않습니다. 미래 알림 발송 전에 실제 기능성 템플릿 동의를 백엔드에 저장해야 하며,
프록시는 동의를 얻지 않습니다.

```ts
const result = await ait.purchase({
  sku: 'coin-pack',
  processProductGrant: async ({ orderId }) => {
    // 서버에서 소유자·SKU·제공사 상태를 검증하고 정확히 한 번 지급합니다.
    return (await backend.verifyAndGrant(orderId)).granted === true;
  },
});
```

`subscribe`는 같은 필수 백엔드 callback과 `offerId`를 받으며 전달된 `subscriptionId`도
callback에 유지합니다. 정확히 `true`인 결과만 승인하고 throw/reject는 false로 전달합니다.
SDK 성공 이벤트는 UI 결과이며 결제·권한의 서버 증명이 아닙니다. 비공개 IAP 검증 원장이
최종 판단 기준입니다. 이벤트 API는 동기 callback과 timeout에서도 한 번만 정리합니다.
기본 이벤트 제한 시간은 120초이고 최대 10분까지 설정할 수 있습니다. Timeout이나
리스너 종료는 이미 생성·결제된 주문이나 진행 중인 서버 지급을 취소하지 않습니다.
새 결제 전에 원래 주문 ID를 대사하세요.

`getPendingOrders`, `getProducts`, `getSubscriptionInfo`, `completeProductGrant`는 미래
상태와 false 완료 응답을 포함해 SDK 결과를 유지합니다. 서버의 영속 지급 후에만 완료를
알립니다. 기존 IAP 복구 계약으로 미확인·대기 주문을 처리하고, 구독 조회만으로 권한을
지급하지 않습니다. 응답을 잃었다고 새 거래 식별자를 발급하지 않습니다.

대기 주문을 복구할 때는 `ait-web/iap`의 `createAppsInTossIapRestoreBridge()`를 사용하세요.
RN 브리지의 `restorePendingOrders`와 같은 흐름을 같은 옵션, 결과, 오류 코드로 실행합니다.
SDK 3 대기 주문을 조회하고, 주문마다 `source: "restore"`로 백엔드 지급을 호출합니다.
그 지급이 성공한 주문만 `completeProductGrant`로 완료를 알립니다. 지급이 실패하거나
시간 초과된 주문은 다음 복구 때까지 대기 상태로 남습니다. 완료 알림을 직접 나중에 보내려면
`completeAfterGrant: false`를 전달하세요.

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

`createShareLink`는 `intoss://` 경로를 받고 `share`는 공유 시트를 엽니다. 공유 시트가
종료된 것은 공유 증거가 아니며 보상을 지급하지 않습니다. 광고는 아래의 전면 광고·DOM 배너 어댑터를 사용하고, 앱 자체 재화만 명시적 서버 정책과 함께
[서버 보상 시도](app-rewards.md)에 연결하세요. 기존 `contactsViral` 리워드 연동은
종료됐습니다. 이 어댑터가 모든 SDK 기능을 감싸지는 않습니다.

## 소비 앱 전환과 검증

설정 파일 `apps-in-toss.config.ts`, 빌드 명령, Devtools는
[공식 SDK 3 전환 가이드](https://developers-apps-in-toss.toss.im/documentation/integration/sdk-3.x)를
따릅니다. 현재 가이드는 SDK 2의 localStorage 데이터를 유지하려면 SDK 3.1.1 이상을
사용하도록 안내합니다. SDK 3.0.0–3.1.0은 다른 origin을 사용했습니다. Kit은 저장소를
복사하거나 자동 변환하지 않으며, SDK 3 번들 출시 후 SDK 2 롤백은 지원되지 않습니다.

CORS는 실제 콘솔 번들의 origin으로 확인하세요.
[출시·테스트 안내](https://developers-apps-in-toss.toss.im/guide/operation/toss)는 SDK 3.1.1 이상과
SDK 1/2에서 `apps.tossmini.com`/`private-apps.tossmini.com`, SDK 3.0.0–3.1.0에서
`web`/`private-web`을 안내합니다. 일반 전환 가이드의 CORS 절은 여전히 이전 주소를
기재하므로 버전별 안내와 실제 관측 origin을 우선합니다. 와일드카드 대신 앱의 명시적
origin을 사용하며 RN에 WebView CORS 검사를 적용하지 않습니다.
[기기 진단 도구](device-diagnostics.md)를 참고하세요.

`bun test packages/ait-web`, 두 `packages:typecheck` 명령과 브라우저 번들을 실행합니다.
명시적 SDK fixture로 정리, 미지원 메서드, 지급 실패, sandbox 로그인 유지, 식별자
정규화와 false·대기 결과를 검증합니다. 브라우저 컴파일은 RN 런타임을 import하지 않는지
검증하며 실기기 로그인·결제·알림·광고 자격을 보장하지는 않습니다. 소비 앱 배포 전 콘솔
QR·기기 검사를 진행하세요.

로그인은 DEFAULT/SANDBOX 외의 미래 문자열 referrer도 유지합니다. 결제 결과는 유효한 원래 주문 ID를 요구하며 order_id 호환 별칭과 다른 네이티브 메타데이터도 유지합니다. SDK 정리 함수가 없으면 이를 허용하고, 제공된 함수는 한 번만 호출합니다.

결제·구독 완료는 도착 순서와 무관하게 같은 주문의 유효한 성공 이벤트와 서버 지급 true를 모두 기다립니다. 같은 주문의 중복 네이티브 지급 callback은 진행 중 결과를 공유합니다. Timeout 후 새로 도착한 지급 callback은 실행하지 않으며 이미 시작한 서버 작업은 대사가 필요합니다.

## RN에서 WebView로 전환할 때 사용하는 공통 헬퍼

이 kit 리비전으로 갱신할 때 소비 앱의 Bun workspaces에 `packages/ait-core`를
추가하세요. RN을 유지하는 앱도 해당합니다. 두 어댑터가 이 소스 workspace를
사용하므로 `trailbase-client`와 함께 등록하고 소비 앱 lockfile을 다시 생성해야
합니다. 기존 RN import와 런타임 동작은 유지되지만 서브모듈 포인터만 갱신하면
새 workspace가 자동 등록되지는 않습니다.

`ait-core`는 플랫폼에 독립적인 전면 광고 생명주기, 스킵권 영수증 컨트롤러,
JSON atom, 분석 라우터·큐, 참여도 헬퍼를 담습니다. 소비 앱은 `ait-rn` 또는
`ait-web`에서 가져오며 각 런타임은 상대 SDK를 로드하지 않습니다.

| import | 용도 |
| --- | --- |
| `ait-web/ads` | 전면 광고 생명주기, `createWebViewBannerAds` DOM 어댑터, 인라인 placeholder 정책, `ait-rn/ads`도 다시 내보내는 runtime 헬퍼 |
| `ait-web/ad-skip` | 요청 ID 저장, 영수증 재조회, 로컬 효과 1회 적용 |
| `ait-web/storage` | JSON atom, 키를 그대로 쓰는 SDK Storage 브리지, 토스 계정이 바뀌면 저장된 세션을 지우는 `createAppsInTossWebSessionStorage` |
| `ait-web/analytics` | TrailBase 수집·라우터와 SDK 3 `Analytics.log` 연결 |
| `ait-web/back-navigation` | `backEvent` 단일 구독과 뒤로가기 한 번의 동작을 정하는 정책. [뒤로가기](#뒤로가기) 참고 |
| `ait-web/diagnostics` | RN과 같은 스키마의 명시적 opt-in 읽기 전용 runtime 스냅샷 |
| `ait-web/engagement` | 유입 경로 정규화, 실제 가시성 기반 노출 및 참여도 헬퍼 |
| `ait-web/notifications` | 기능성 메시지 백엔드 클라이언트와 동의 결과 정규화 |
| `ait-web/iap` | 지급 백엔드 클라이언트, 공유 IAP 오류 클래스, 대기 주문 복구 브리지 |
| `ait-web/promotion` | 프로모션 캠페인 지급 요청·상태 백엔드 클라이언트 |
| `ait-web/runtime` | 운영 환경, 플랫폼, 토스 앱 버전, 네트워크, 최소 버전 확인 |
| `ait-web/share` | SDK 3 공유 링크 bridge와 딥링크·OG 이미지·메시지 헬퍼 |
| `ait-web/shopping` | 쇼핑 링크 검증과 중복 실행을 막는 열기 bridge(SDK 3 `openURL` 주입) |

`ait-web/runtime`은 deprecated된 최상위 getter 대신 SDK 3 `Environment`, `Device`
namespace를 읽습니다. 토스 앱 밖이거나 읽기에 실패하면 운영 환경은 production이 아니라
`unknown`입니다.

저장된 세션은 일반 `ait.storage`가 아니라 `createAppsInTossWebSessionStorage`로 읽으세요.
RN의 계정 확인을 그대로 유지해, 세션을 읽을 때 기기에 저장된 익명 hash와 현재 토스 계정을
비교하고 다르면 두 세션을 모두 지운 뒤 null을 반환합니다. `sessions.storage`와 키를
trailbase-client 세션 관리자에 넘기세요. 첫 실행의 `adoptAppSession`처럼 계정이 기록되기
전에 세션을 저장하면 현재 계정을 먼저 기록하므로 다음 읽기에서 세션이 유지됩니다.
계정 조회가 10초 안에 응답하지 않으면 실패로 처리합니다. 읽기는 계정을 기록하거나 세션을
지우지 않고 실패하므로 저장된 세션이 없는 것으로 다루고, 저장은 아무것도 쓰지 않고 실패하며
로그아웃 정리 같은 이후 쓰기는 그대로 실행됩니다. 읽기 실패 뒤처럼 현재 앱 실행에서 아직
읽기로 계정을 확인하지 못했다면, 세션을 저장할 때 계정을 먼저 확인하고 다른 계정의 hash를
바꿔 기록하므로 이전 계정이 그 세션을 복원하지 못합니다. `revalidateAnonymousHash: false`는 RN 기본값처럼 저장된 계정을 그대로 믿으며 계정을
격리하지 않습니다. 이 hash는 계정 변경을 감지할 때만 쓰며, 인증은 여전히 새 코드를
교환합니다.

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

이 raw 브리지는 전달한 키를 그대로 사용합니다. `ait.storage`는 `${appKey}.`를
앞에 붙이므로 기존 키에 접두사가 중복되지 않게 한 방식을 선택하세요. Native에서
WebView로 전환했을 때 과거 SDK Storage가 실제 기기에서도 읽히는지는 별도
검증해야 합니다. 이 헬퍼는 browser localStorage를 복사하거나 저장 계정을
인증하지 않습니다.

전면 광고는 기존의 시작·완료 시간 제한을 구분합니다. 광고가 보이면 시작 제한을
해제하고 진행 이벤트가 별도 완료 복구 제한을 갱신합니다(기본 10분). 리워드 완료는
SDK의 보상 이벤트가 있어야 합니다. 닫기나 스킵권 사용으로 광고 노출·보상 이벤트를
만들지 않습니다. 전면형의 기존 노출·시간 기반 완료 fallback은 유지합니다.

`createWebViewBannerAds`는 `@ait-kit/sdk`의 DOM 어댑터에 위임합니다. 어댑터
인스턴스를 공유하고 소비 앱의 슬롯이 보일 때 붙이며 unmount 시 handle을
파괴하세요. kit은 UI 컴포넌트를 mount하거나 배너를 자동 새로고침하지 않습니다.

SDK 3에는 RN의 `Analytics.init` logger hook이 없습니다. 웹 설정은 매핑한 이벤트를
`Analytics.log`로 보내며 `press`는 `click`, `custom`·`area`는 `event`, screen·impression은
같은 타입을 사용합니다. 민감정보를 정리한 scalar 파라미터만 SDK에 보내며 중첩 값은
TrailBase 상세 수집에서 유지할 수 있습니다. `mapEvent`를 명시해야 SDK로 전송됩니다.
bootstrap 허용 목록과 수집 끄기 설정은 두 수집처에 적용됩니다. 라우터를 거치지 않은
직접 SDK 로그는 미러링되지 않습니다. 런타임 이벤트에는 금액 기준 광고수익이 없으므로
소비 앱의 보고서에서 날짜·광고그룹별 콘솔 수익을 결합하고 미수집 값은 결측으로 두세요.

kit 검증은 splitting 유무별로 축소한 브라우저 번들을 실행합니다. 새 코드 인증,
기존 저장 키, 광고 보상 콜백, 스킵권 응답 유실·재시작 재조회, 실험군 정보 전달을
검사하고 전이 의존성의 RN SDK·Granite import를 차단합니다. RN 회귀 및 최소 SDK
타입 검사도 함께 실행합니다. 소비 앱은 React DOM 화면, 라우팅, 안전 영역,
가시성·뒤로가기 처리, SDK 3 설정·빌드, 명시적 CORS를 별도 전환해야 합니다.
출시 후 SQL 보고서에서 군 배정·광고 완료·스킵권 사용을 확인하고 군별 콘솔 수익
보고서와 대조하세요. 이 헬퍼 변경으로 실험이나 출석 정책을 바꾸지는 않습니다.

### 구매 취소

상품 지급 시작 전 스토어의 `USER_CANCELED` 오류를 받으면 `purchase()`와
`subscribe()`는 `WebAdapterError.code === "USER_CANCELED"`로 거절하고 즉시
구독을 해제합니다. 소비 앱은 표시된 상품과 가격을 유지하면서 대기 상태를
해제할 수 있습니다. 지급이 시작된 이후 오류는 구매 복구 경로로 처리합니다.
콜백 타임아웃은 SDK 콜백 누락에 대한 제한이며 네이티브 결제 화면이 닫히는
시점을 제어하지 않습니다.

## 뒤로가기

`backEvent`를 구독하지 않는 WebView 앱은 SDK 기본 동작을 따릅니다. 뒤로가기는
WebView 이력을 거슬러 올라가고, 이력이 없으면 앱을 닫습니다. 이 기본 동작이 출시
체크리스트를 이미 만족한다면 그대로 두세요. 화면 이력은 여전히 앱의 책임이며,
[React Native](client-adapters.md#react-native-화면-이력과-뒤로가기)에서 설명한 것처럼
가로채기는 빠진 이력을 대신하지 못합니다.

기본 동작으로 표현할 수 없는 경우가 세 가지 있고, 모두 검수에서 자주 지적됩니다.

- **화면 위에 무언가 열려 있는 경우.** 시트와 대화상자는 이력 항목이 아닙니다.
  안드로이드 시스템 뒤로가기는 브라우저가 `<dialog>`를 닫아 줄 수 있지만 내비게이션
  바의 뒤로가기 버튼은 그렇지 않아서 버튼이 동작하지 않는 것처럼 보입니다.
- **첫 화면에서는 앱이 닫혀야 하는 경우.** 탭 바가 있으면 탭을 누를 때마다 이력이
  쌓여서, 첫 화면에서 뒤로가기를 눌러도 앱이 닫히지 않고 탭을 되짚습니다.
- **아무 동작 없이 끝나는 처리기.** 앱이 구독하는 순간 토스는 뒤로가기를 직접
  처리하지 않습니다. 중간에 그냥 반환하는 처리기는 아무 결과도 남기지 않습니다.

`createAppsInTossBackNavigation`은 앱 수명 동안 한 번의 구독으로 이 경우들을
처리합니다. 뒤로가기 한 번은 반드시 아래 단계 중 하나로 끝납니다.

| 단계 | 조건 | 결과 |
| --- | --- | --- |
| `overlay` | `dismissOverlay()`가 무언가를 닫음 | 다른 것은 움직이지 않음 |
| `exit` | 경로가 `rootPaths`에 있거나, 이전 화면이 없는 내부 화면(딥링크로 진입) | `closeView()` |
| `root` | 경로가 `siblingPaths`에 있음 | `goToRoot()` |
| `back` | 이전 화면이 있는 그 밖의 화면 | `goBack()` |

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

const stop = await back.start(); // 앱 시작 시 한 번
router.subscribe("onResolved", () => void back.syncSwipeBack());
```

- `dismissOverlay`의 기본값은 `dismissTopDialog`입니다. 맨 위에 열린 `<dialog>`에
  Escape와 같은 `cancel` 이벤트를 보내고, 소유한 컴포넌트가 닫지 않았으면 직접
  닫습니다. 시트가 `<dialog>`가 아니면 직접 함수를 넘기고, 실제로 무언가를 닫았을
  때만 `true`를 반환하세요.
- `syncSwipeBack`은 앱을 닫는 iOS 가장자리 스와이프를 `rootPaths`에서만 켭니다.
  해당 설정이 없는 SDK 버전에서는 아무 일도 하지 않습니다.
- 구독은 한 번만 하세요. 화면이 바뀔 때마다 다시 구독하면 처리기가 없는 순간이
  생기고, 그때는 SDK 기본 동작이 뒤로가기를 처리합니다.
- 라우터나 `dismissOverlay`가 예외를 던지면 아무 일도 하지 않는 대신 앱을 닫습니다.
  `goBack`과 `goToRoot`에서는 라우터의 promise를 그대로 반환하세요(`void`로 버리지
  마세요). 나중에 실패한 이동도 앱을 닫는 것으로 끝납니다.
- `dismissTopDialog`는 포커스를 가진 대화상자를 맨 위로 보고, 없으면 문서 순서로
  판단합니다. 브라우저는 실제 쌓인 순서를 알려 주지 않으므로, 대화상자가 다른
  순서로 쌓일 수 있다면 직접 `dismissOverlay`를 넘기세요.
- `start()`가 돌려주는 함수는 여러 번 호출해도 안전하고, 그 뒤에 시작된 구독을
  제거하지 않습니다.
- `press(exit)`는 SDK 없이 같은 판단을 실행합니다. 테스트와, 토스 셸이 없는 로컬
  미리보기 도구에서 사용합니다.

내비게이션 바가 뒤로가기 버튼을 보여 주는 화면에는 자체 뒤로가기 컨트롤을 두지
마세요. 출시 체크리스트는 둘이 동시에 보이는 것을 반려합니다. 정책과 타입
(`resolveBackStep`, `BackStep`)은 플랫폼 중립이며 `ait-core/back-navigation`에
있습니다.

재제출 전에 제출한 번들에서 재현하세요. 내비게이션 바 뒤로가기 버튼, 안드로이드
시스템 뒤로가기, iOS 가장자리 스와이프를 첫 화면, 탭, 내부 화면, 시트가 열린 상태,
딥링크로 진입한 직후에 각각 확인합니다. 정책 단위 테스트가 통과했다는 사실만으로는
이것이 확인되지 않습니다.
