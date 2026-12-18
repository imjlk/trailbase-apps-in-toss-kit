# TrailBase 업스트림 추적

이 저장소는 TrailBase 기반 AppsInToss 서비스를 위한 재사용 가능한 통합 kit입니다.
TrailBase 서버를 vendoring하지 않습니다. TrailBase server, client, runtime, Rust
toolchain 변경은 업스트림 호환성 입력값으로 추적합니다.

## 공식 업스트림 소스

- GitHub repository: https://github.com/trailbaseio/trailbase
- GitHub releases: https://github.com/trailbaseio/trailbase/releases
- CHANGELOG: https://raw.githubusercontent.com/trailbaseio/trailbase/main/CHANGELOG.md
- Website/docs: https://trailbase.io/

## 호환성 정책

아래 값은 이 kit의 정책 값입니다.

- Kit minimum supported TrailBase server: `TBD`
- Last verified TrailBase server: `0.38.0`
- Last verified TrailBase release date: `2026-12-16`
- Upstream latest TrailBase server: `0.38.0`
- Upstream latest TrailBase release date: `2026-12-16`
- Upstream Rust MSRV/MVRV from release notes: `1.93`
- Upstream Rust toolchain from release notes: `1.95`

Kit minimum supported TrailBase server는 자동으로 올리지 않습니다. 도입 앱의 smoke
test가 통과한 뒤에만 사람이 올립니다.

수동 서버 호환성 값은 `data/trailbase-compat-policy.json`에도 기록합니다. 이 파일은
업스트림 최신 릴리스에서 자동 생성하지 않습니다. 업스트림 최신 버전과 이 kit가 지원한다고
선언한 버전은 서로 다른 신호이기 때문입니다.
TrailBase `0.38.0`은 일회용 kit WASM/auth/Record API/SSE fixture와 analytics 다중 DB
smoke를 통과한 마지막 검증 버전입니다. Docker와 `bun run trailbase:wasm:smoke`,
`bun scripts/smoke-trailbase-analytics-multidb.mjs`로 재현할 수 있습니다.
Smoke는 명시적인 proxy stub mode를 쓰며 컨슈머 checkout이나 배포를 변경하지 않습니다.
컨슈머 실기기·production 검증은 앱이 소유하며 kit minimum은 TBD로 유지합니다.

Rust 도구 버전은 `.mise.toml`과 `rust-toolchain.toml`에 함께 노출합니다. 개발자가 repo
toolchain을 설치할 때는 `mise`를 기본 진입점으로 사용하고, `rust-toolchain.toml`은 Cargo,
rustup, editor, CI가 표준 Rust 프로젝트 방식으로 동작하도록 유지합니다.

`bun run trailbase:rust-policy:check`는 LF와 Windows CRLF checkout을 모두 허용하며
파일을 다시 쓰지 않습니다. 실제 정책 값 변경을 동기화할 때는 기존 CRLF 줄바꿈을
보존합니다. 버전 값이 다르면 `--check`는 계속 실패합니다.

새 `.mise.toml`을 받은 뒤에는 이 checkout에서 `mise trust`를 한 번 실행하고,
`mise install`로 고정된 tool을 설치하세요.

## Renovate가 추적하는 업스트림 버전

<!-- renovate: datasource=github-releases depName=trailbaseio/trailbase extractVersion=^v(?<version>.*)$ versioning=semver -->
- `trailbase-server-github-release`: `0.38.0`

<!-- renovate: datasource=crate depName=trailbase-wasm versioning=cargo -->
- `trailbase-wasm`: `0.6.1`

<!-- renovate: datasource=crate depName=trailbase-client versioning=cargo -->
- `trailbase-client`: `0.10.1`

<!-- renovate: datasource=npm depName=trailbase versioning=npm -->
- `trailbase-js-client`: `0.14.4`

이 Renovate marker block이나 `renovate.json`을 수정했다면 `bun run renovate:validate`로
설정을 검증하세요. 이 명령은 실행 시점에 `npx`로 Renovate validator를 설치해서 쓰므로
validator를 dependency로 커밋할 필요는 없습니다.

## 검토한 호환성 변경

- `0.29.0`은 username 기반 auth와 anonymous auth를 추가하고 `_user.email`을
  case-insensitive로 바꾸며 email 값 정규화를 중단합니다. Kit은 Apps in Toss identity를 계속
  TrailBase `_user`에 매핑합니다. 도입 앱 auth smoke는 기존 synthetic identity와 session
  bootstrap을 확인해야 합니다.
- `0.30.0`은 custom Rust server 구성 API를 변경합니다. 이 kit은 custom TrailBase server
  binary를 배포하지 않지만, custom binary를 쓰는 도입 앱은 `api::serve()` 또는
  `Server::init*` 연동을 수정해야 합니다.
- `0.31.0`은 batch/transaction Record API 응답을 operation마다 결과 하나를 반환하는 형태로
  바꿉니다. 이 API를 쓰는 도입 앱은 응답 parsing을 수정해야 합니다.
- `0.31.1`은 `--data-dir`/`DATA_DIR`을 deprecated 처리하고 `--depot`/`DEPOT`을 권장합니다.
  Kit runtime은 `--depot`이 없는 `0.28.6` 같은 이전 서버와의 호환성을 위해 아직 허용되는
  legacy `--data-dir` 표기를 유지합니다. `--depot`이 없는 버전보다 minimum supported server를
  높인 뒤 runtime 명령을 전환하세요.
- 최신 Rust client는 `0.10.1`, JS client는 `0.14.4`이며 `trailbase-wasm`은 이제
  `0.6.1`입니다. Kit의 optional JS peer 범위 `>=0.12.1 <1`은 이미 `0.14.4`를 허용합니다.

## Release Watch 출력물

`TrailBase release watch` workflow는 업스트림 snapshot을 아래 경로에 씁니다.

- `data/upstream/trailbase/latest-release.md`
- `data/upstream/trailbase/version-policy.json`

Release-watch PR을 머지하기 전에 생성된 영어 snapshot에 맞춰
`data/upstream/trailbase/latest-release-ko.md`를 수동 갱신하고 tag, 게시 시각, 링크를
대조하세요. 양쪽 추적 문서의 upstream-latest 버전·날짜도 같은 리뷰에서 맞춥니다.
Workflow PR 체크리스트에서 필수로 확인하며 snapshot script는 노트를 번역하지 않습니다.
컨슈머 호환성 검증 전에는 수동 last-verified·minimum-server 정책을 유지하세요.

Snapshot script는 먼저 최신 GitHub release를 읽습니다. Release notes에 Rust 정책이 없으면
TrailBase CHANGELOG에서 Rust MSRV/MVRV 또는 toolchain 변경을 언급한 가장 최신 섹션을
찾습니다.

정기 release-watch workflow를 사용하기 전에 `TRAILBASE_RELEASE_WATCH_TOKEN`이라는 repo secret을
설정하세요. 이 secret은 해당 저장소에 branch push와 pull request 생성 권한이 있는
fine-grained PAT 또는 GitHub App token이어야 합니다. Workflow는 이 non-default token을 사용해
생성된 PR이 downstream `pull_request` check를 자동으로 트리거하도록 합니다. Secret이 없으면 CI
없는 PR을 만들지 않도록 workflow가 빠르게 실패합니다.

## 도입 앱 서버 버전 참고 진단

도입 앱은 복사해 간 Docker Compose 파일과 TrailBase 서버 이미지 태그를 직접 소유합니다. 그래서
이 kit는 도입 앱이 업스트림 최신보다 낮은 TrailBase 서버를 사용한다는 이유만으로 CI를 실패시키지
않습니다. 앱이 고정하고 검증한 버전이라면 낮은 버전도 유효할 수 있습니다.

도입 앱의 CI나 배포 runbook에서 앱의 TrailBase 서버 태그와 kit의 수동 정책 사이의 관계를 보고
싶다면 참고 진단 스크립트를 사용하세요.

```bash
node vendor/trailbase-apps-in-toss-kit/scripts/check-trailbase-version-policy.mjs \
  --compose docker-compose.yml

node vendor/trailbase-apps-in-toss-kit/scripts/check-trailbase-version-policy.mjs \
  --image trailbase/trailbase:0.38.0

CI_STRICT=1 node vendor/trailbase-apps-in-toss-kit/scripts/check-trailbase-version-policy.mjs \
  --version 0.38.0
```

일반 모드에서는 경고를 출력하되 성공으로 종료합니다. Strict 모드에서는 선언된 kit minimum보다
낮거나, last verified보다 높거나, 서버 이미지 태그가 moving/unparseable인 것처럼 구체적인 정책
위반을 확인할 수 있을 때만 실패합니다. Kit minimum이 아직 `TBD`이면 minimum-version gate는
건너뛰지만, last verified 상한 검사는 계속 적용합니다.

## TrailBase 변경 리뷰 체크리스트

- Release notes에서 breaking API behavior를 확인합니다.
- Record API, auth, realtime subscription, WASM runtime, auth-ui 변경 사항을 확인합니다.
- TrailBase가 Rust MSRV/MVRV 또는 toolchain을 올렸는지 확인합니다.
- 정책 toolchain으로 Rust WASM guest check를 실행합니다.
- 실제 또는 stub TrailBase instance로 도입 앱 smoke test를 실행합니다.
- 호환성이 검증된 뒤에만 template을 갱신합니다.

## Guest ABI와 인증 migration

컨슈머를 `0.33.14`에서 업그레이드하기 전에 `UserIdentifier` 정책을 확인하세요.
`0.33.16`은 미지정 정책의 fallback을 `ONLY_EMAIL`로 변경합니다. 이메일 없는 외부
사용자는 앱이 `REQUIRE_USERNAME` 같은 적절한 정책을 명시하지 않으면 로그인할 수
없게 될 수 있습니다. 이전 fallback에 의존하지 말고 의도한 계정 식별자로 제공자
로그인을 다시 검증하세요.

검증 기준은 2026-11-03에 `0.33.14`에서 `0.35.9`로 올라갔습니다. `0.35.9`에는 시간
차이를 이용한 계정 열거 side-channel 수정(`0.33.23`), 비싼 비밀번호 해시 작업을 async
runtime 밖으로 옮기고 5초 timeout을 둔 변경(`0.34.2`), `email`/`unverified_email` 간
유일성과 이메일 미검증 사용자의 주기적 정리(`0.34.4`), Wasmtime 보안 갱신(`0.34.7`,
`0.35.2`, `0.35.8`)이 포함됩니다. 정리 작업은 검증된 이메일이 없는 사용자만 지웁니다.
Kit의 새 스키마용 helper는 검증된 service email을 직접 저장하므로 익명 service
principal은 정리 대상이 아닙니다. 아직 `0.33.14`를 쓰는 컨슈머는 새 조합으로 옮기고,
배포 전 인증 데이터·세션 동작과 앱 자체 smoke test를 확인하세요.

TrailBase `0.34.0`부터 비동기 WASM SQL host의 `ATTACH DATABASE` 상대 경로 기준은
프로세스 작업 디렉터리에서 `<depot>/data`로 바뀌며 상위 디렉터리 참조를 허용하지 않습니다.
`Transaction::execute`는 `0.38.0`까지도 SQLite를 직접 사용하므로 상대 경로의 기준이
프로세스 작업 디렉터리입니다. fallback에 bind할 경로를 바꾸기 전에 SQL API를 확인하세요.
API 차이와 upstream 소스는 [analytics fallback initializer](analytics.md)에 설명합니다.
Kit smoke는 WASM에서 DB를 연결하지 않으므로 컨슈머는 업그레이드 전후 쓰기가 같은 기존
파일에 도달하는지 확인해야 합니다.

중간 버전의 다른 변경도 확인하세요. `0.33.15`는 WASM에서 연결할 수 있는 DB를
제한하고 guest `execute_batch`를 추가합니다. `0.33.18`은 batch·transaction 오류의
500 응답을 400으로 바로잡아 재시도 분류에 영향을 줄 수 있습니다. `0.33.22`는 Rust
guest panic에 즉시 응답하고 실패한 instance를 공유 pool에서 제거하며 JS/TS WASM
`execute_batch`를 추가합니다. `0.34.3`은
오래 실행되는 WASM job timeout을 수정합니다. `0.34.5`의 transaction API는 지원하지
않는 파일 쓰기를 거부하고, `0.34.6`은 `<depot>/wasm/` 외부 component용
`--runtime-extra-components`를 추가합니다. 인증·보조 DB와 함께 custom job,
batch 오류 처리, component 경로를 검토하세요.

`0.35.0`은 transaction과 batch 작업 안에서 파일 쓰기를 허용하며(`0.36.0`에서 이 파일
지원은 다시 제거됩니다. 아래 참고), API 충돌 정책에
따라 무시된 batch insertion을 응답에서 빼지 않고 "skipped" 자리표시 id로 반환합니다.
batch insert 결과를 요청 순서와 짝지어 처리하거나 반환된 id를 모두 생성된 레코드로
취급하는 컨슈머는 응답 파싱을 수정해야 합니다. kit 패키지는 batch insertion을 보내지
않습니다. `0.35.2`는 처리 대기 작업이 많을 때의 DB 정상 종료를 수정하고, 서버를
시작하지 않고 migration을 적용하는 `trail migration`을 추가하며, 보안 권고에 대응해
Wasmtime을 갱신했습니다. fresh-start·migration runbook은 컨슈머가 고정한 서버에 이
명령이 포함된 뒤에만 사용하세요.

TrailBase 0.32는 component interface를 변경했습니다. 이 checkout은
`trailbase-wasm` 0.6.1로 빌드하므로 호환 서버와 함께 배포해야 하며 검증한 조합은
0.38.0입니다. 컨슈머 Rust component를 모두 다시 빌드하고 upstream 안내에 따라
first-party auth-ui component도 갱신하세요. 조합 migration을 준비하기 전에는 기존
kit/server pair를 유지하세요. 최소 버전 정책을 TBD로 유지한다는 것이 새 component가
0.32 이전 서버에서 실행된다는 뜻은 아닙니다.

TrailBase 0.31.2는 `_user.verified`를 별도 `unverified_email` 컬럼으로 바꾸었고
null이 아닌 `email`은 검증된 주소를 나타냅니다. Kit는 transaction 안에서 스키마를
확인합니다. 이전 스키마에는 verified flag를 쓰고, 새 스키마에는 검증된 service email을
직접 저장합니다. 기존 unverified-only service principal은 비밀번호를 초기화하지 않고
승격할 수 있습니다. 이미 검증된 계정의 진행 중인 이메일 변경을 덮거나 여러 미검증
service identity 중 하나를 임의로 선택하지 않습니다. Token 발급은 공식 로그인과
비밀번호 회전 경로를 유지합니다.

검토 범위에는 0.31.3의 중첩 JSON 구독 수정, 0.32의 Rust guest 재사용·auth-ui metadata,
0.33의 refresh token 엔트로피·OAuth cookie 수정, 0.33.14까지의 admin UI·SQL 도구 변경,
이 절에 정리한 0.33.15–0.38.0 변경이 포함됩니다. Postgres 호환성은 선언하지 않으며
kit SQL·통합 smoke는 SQLite 기준입니다.
Guest instance가 여러 요청에 재사용될 수 있으므로 사용자·요청 상태를 Rust 전역 cache에
보관하지 마세요.

CI smoke는 명시적인 `compat-smoke` feature로만 fixture를 빌드하고, 전용 Docker network와
loopback host port에서 일회용 컨테이너를 실행합니다. 기능성 원장 template과 auth/ACL/SSE를
검증한 뒤 컨테이너·network·depot을 제거합니다. 실제 서비스에 이 fixture를 설치하지 마세요.
실제 Toss 인증서·구매, auth-ui UX, 컨슈머 전체 migration을 검증하는 테스트는 아닙니다.

`0.35.6`은 SSE 버퍼링 방지 헤더를 추가하고 SQLite WAL 및 종료 처리를 개선합니다. `0.35.7`은 SSE 스트림 다중화를 위한 HTTP/2 협상을 활성화하고 WASM SQLite 확장 런타임을 HTTP handler와 분리하며 종료 순서를 개선합니다.

`0.35.8`은 주로 Wasmtime 보안 권고에 대응하며, 다중 DB SQLite 연결을 in-memory `main`으로 열고 기본값이 아닌 `main` DB에도 base·user migration을 적용합니다. `0.35.9`는 로그인하지 않은 `/api/auth/v1/logout` 요청에 401을 반환하고 JSON 요청을 리다이렉트하지 않으며, 보안 권고에 대응해 의존성을 갱신합니다. 두 버전 모두 `0.35.9` 검증 기준에 포함됩니다.

`0.35.10`은 읽기 전용 파일의 내부 id를 list API로 알아낸 뒤 그 파일을 삭제할 수 있던 문제를 고치고, 공백을 무시하도록 UUID 파싱을 더 일관되게 바꿉니다. `0.35.11`은 롤백된 트랜잭션의 변경 이벤트를 더 이상 보내지 않습니다. `0.35.12`는 hook/subscription 수명 주기를 단순화하고, 레코드 단위 subscription과 레코드 삭제가 경쟁해 subscription이 고아로 남을 수 있던 문제를 고칩니다. 세 릴리스 노트 모두 Rust MSRV/MVRV, toolchain, WASM component interface 변경은 언급하지 않습니다. 세 버전 모두 `0.36.1` 검증 기준에 포함됩니다. 레코드 컬럼에 파일을 저장하는 컨슈머는 자체 smoke test를 거친 뒤 `0.35.10` 수정을 반영하세요.

`0.36.0`은 불투명한(암호화된) 파일 token을 추가해 부분 업데이트에서 `std.FileUploads` 컬럼의 파일을 하나씩 추가·삭제할 수 있게 합니다. Token은 특정 레코드와 컬럼에 묶이므로 파일을 다른 컬럼으로 옮길 수 없습니다. 파일 쓰기 일관성도 강화되어 create·update는 파일 내용이 기록되고 모든 참조가 유효한 파일을 가리킬 때만 성공합니다. 이 보장을 위해 `0.36.0`은 batch 작업과 transaction의 파일 지원을 제거해 `0.35.0`의 허용을 되돌리고, 파일 업로드의 요청·응답·저장 표현을 분리합니다. Kit template과 패키지는 파일 업로드 컬럼을 선언하지 않고 batch·transaction Record API 요청도 보내지 않으므로 kit 자체는 영향을 받지 않습니다. batch나 transaction으로 파일을 쓰는 컨슈머는 해당 쓰기를 레코드 단위 create/update 호출로 옮겨야 하며, 파일 컬럼을 쓰는 컨슈머는 업그레이드 전에 파일 읽기·쓰기·부분 업데이트를 다시 검증하세요.

`0.36.1`은 알려진 신뢰 리버스 프록시 구성을 지정하는 `ProxyConfig`(`config.textproto`의 `server.proxy`)를 추가합니다. `client_ip_header`는 로깅과 rate limiting(`auth_ip_rate_limit` 포함)에 쓸 클라이언트 IP를 어느 헤더에서 꺼낼지 정하고, `trusted_proxies`는 `X-Forwarded-For`를 오른쪽부터 읽을 때 건너뛸 프록시 주소 목록입니다. `0.36.1`은 이 항목을 CIDR 범위가 아닌 정확한 IP 주소로 파싱합니다. `proxy`를 지정하지 않으면 여러 프록시 헤더 중 먼저 찾은 값을 쓰는 기존의 느슨한 fallback이 유지되며, 해당 헤더를 설정하는 프록시를 거치지 않은 요청에서는 클라이언트가 값을 위조할 수 있습니다. Kit template은 `server.proxy`를 설정하지 않습니다. Coolify 같은 리버스 프록시 뒤에 배포하는 컨슈머는 명시적인 설정을 검토하세요. 값을 덧붙이는 프록시 하나가 TrailBase 앞에 있으면 `X_FORWARDED_FOR`, 추가 hop이 있으면 hop마다 `trusted_proxies`, CDN이 유일한 진입 경로일 때만 `CF_CONNECTING_IP` 같은 CDN 헤더를 쓰는 식입니다. `0.36.1`은 Admin UI ERD 노드 위치도 유지하며 보안 권고에 대응해 Rust·JavaScript 의존성을 갱신합니다. `0.35.9`와 `0.36.1` 사이에는 Wasmtime `48.0.9`와 `jsonwebtoken` 12가 포함됩니다.

`0.36.2`는 `0.36.1`에서 추가된 `server.proxy` 설정을 다루는 Admin UI 화면을 추가해, 운영자가 `config.textproto`를 직접 고치지 않고도 클라이언트 IP 헤더와 신뢰 프록시를 지정할 수 있게 합니다. Wasmtime 보안 권고에 대응해 Rust 의존성도 갱신합니다(Wasmtime `48.0.9`에서 `48.0.10`으로). Upstream 변경은 WASM host, WIT, guest crate 소스를 건드리지 않으므로 이번 단계에서 guest component를 다시 빌드할 필요는 없습니다. Wasmtime 수정은 서버의 WASM host에 들어 있으므로, Rust WASM guest를 쓰는 컨슈머는 자체 smoke를 통과한 뒤 서버 고정 버전을 `0.36.2`로 올려야 합니다.

`0.36` 릴리스는 모두 Rust MSRV/MVRV(`1.93`)와 toolchain(`1.95`)을 바꾸지 않고, `bun run trailbase:rust-policy:check`도 동기화 상태를 유지합니다. Upstream WASM host 소스는 `0.35.9` 이후 바뀌지 않았고 `trailbase-wasm`은 계속 `0.6.1`입니다. 검증 기준은 2026-11-22에 `0.35.9`에서 `0.36.1`로, 같은 날 다시 `0.36.2`로 올라갔습니다. 일회용 WASM smoke(operations hold 유무 모두), analytics 다중 DB smoke, owned-currency SQL smoke가 `trailbase/trailbase:0.36.2`에서 통과했습니다. 컨슈머 실기기·production 검증은 아니며 kit minimum은 TBD로 유지합니다.

`0.36.3`은 멀티테넌시 작업 전 마지막 릴리스이며, 보안 권고에 대응해 의존성을 갱신합니다.

`0.37.0`은 초기 멀티테넌시를 추가합니다. Tenant template(`config.textproto`의 `tenant_templates`, migration은 `<depot>/templates/<name>`)이 스키마를 정의하고, `tenant_template`을 지정한 Record API는 로그인한 멤버를 tenant마다 분리된 DB(`<depot>/data/<template>/<tenant-id>.db`)로 보냅니다. 설정 변경은 추가형(`Config.tenant_templates`, `RecordApiConfig.tenant_template`)이며 kit template은 둘 다 쓰지 않습니다. Upstream이 밝힌 제한은 DB 간 foreign key 미지원, template migration·멤버십 관리용 Admin UI 없음, template migration hot reload 없음, Postgres 미지원, 일부 클라이언트 라이브러리의 tenant 로그인 미지원입니다. `0.37.1`은 `?redirect_to=`의 protocol-relative URI를 거부합니다. Kit 코드는 `redirect_to`를 넘기지 않으며, 자체 인증 redirect 대상을 보내는 컨슈머는 절대 URL이나 경로만 있는 URL을 쓰세요. `0.37.2`는 버전 파싱 문제를 고치려고 `regex` crate의 기본 feature를 다시 켭니다. `0.37.3`은 멀티테넌트 API의 변경 구독을 지원하고 보안 권고에 대응해 의존성을 갱신합니다.

`0.36.2`에서 `0.37.3`까지 upstream 변경은 WASM host, WIT, guest crate 소스를 건드리지 않고(guest crate manifest는 의존성만 올림), Rust MSRV/MVRV(`1.93`)와 toolchain(`1.95`)도 그대로이며 `trailbase-wasm`은 계속 `0.6.1`입니다. 이번 단계에서 guest component를 다시 빌드할 필요는 없습니다. 검증 기준은 2026-12-06에 `0.36.2`에서 `0.37.3`으로 올라갔습니다. 일회용 WASM smoke(operations hold 유무 모두), analytics 다중 DB smoke, owned-currency SQL smoke가 `trailbase/trailbase:0.37.3`에서 통과했습니다. 컨슈머는 `0.36.3`, `0.37.1`, `0.37.3`의 보안 수정을 받으려면 자체 smoke를 통과한 뒤 서버 고정 버전을 올리세요. 컨슈머 실기기·production 검증은 아니며 kit minimum은 TBD로 유지합니다.

`0.37.4`는 비밀번호 변경 API에 기본값이 true인 `invalidate_sessions` 옵션을 추가합니다. 이제 auth API로 비밀번호를 바꾸면 그 사용자의 모든 세션이 끝납니다(OWASP 3.3.3). Kit helper는 service principal의 비밀번호 hash를 SQL로 쓰고 공식 로그인 API로 로그인하므로 이 경로를 거치지 않습니다. `0.37.5`는 PKCE code verifier를 사용 즉시 소모하고, 대기 중인 인증 이메일 재발송을 고치며, 보안 권고에 대응해 의존성을 갱신합니다. `0.37.6`은 레코드 목록의 `order` 컬럼이 `_`로 시작하거나, Record API에서 제외됐거나, JSON을 담으면 거부하고 SQLite를 3.55로 올립니다. Kit 패키지는 `order` 파라미터를 보내지 않습니다. 그런 컬럼으로 정렬하는 컨슈머는 해당 쿼리를 바꿔야 합니다. `0.37.7`은 OAuth 계정 연결·해제 흐름과 새 `oauth_unlink_template` 이메일 템플릿을 추가하고, TOTP secret 재등록을 거부하고, OTP 코드를 소모해 TTL 안에서 다시 쓰지 못하게 하고, WASM 제거 경로를 더 엄격히 제한합니다. `0.38.0`은 이메일 확인 토큰을 경로 파라미터에서 `?claim=` 쿼리 파라미터로 옮겨(`/api/auth/v1/verify_email/confirm`, `/api/auth/v1/change_email/confirm`) 일부 auth API 로그에서 JWT와 이메일 주소를 지우고, MFA 계정이 이메일이나 사용자 이름을 바꿀 때 TOTP 코드를 요구하며, 일부 브라우저의 쿠키 삭제 문제를 고칩니다. Kit template에는 사용자 정의 이메일 템플릿이 없고, kit 코드는 login, refresh, logout auth API만 호출합니다. 인증·이메일 변경 템플릿을 직접 쓰는 컨슈머는 링크를 `?claim=`으로 만들어야 하고, `change_email`이나 `change_user`를 직접 호출하는 컨슈머는 MFA 계정에 TOTP를 넘겨야 합니다.

`0.37.3`에서 `0.38.0`까지 upstream 변경은 WASM host, WIT, guest crate 소스를 건드리지 않고(guest crate manifest는 `wit-bindgen`만 올림), Rust MSRV/MVRV(`1.93`)와 toolchain(`1.95`)도 그대로이며 `trailbase-wasm`은 계속 `0.6.1`입니다. 이번 단계에서 guest component를 다시 빌드할 필요는 없습니다. 검증 기준은 2026-12-18에 `0.37.3`에서 `0.38.0`으로 올라갔습니다. 일회용 WASM smoke(operations hold 유무 모두), analytics 다중 DB smoke, owned-currency SQL smoke, functional-ledger SQL smoke가 `trailbase/trailbase:0.38.0`에서 통과했습니다. 컨슈머는 위의 이메일 템플릿과 `order` 안내를 확인한 뒤, `0.37.4`–`0.38.0`의 인증 강화를 받으려면 자체 smoke를 통과한 다음 서버 고정 버전을 올리세요. 컨슈머 실기기·production 검증은 아니며 kit minimum은 TBD로 유지합니다.
