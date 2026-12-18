# TrailBase v0.38.0

- 게시 시각: 2026-12-16T19:50:54Z
- 릴리스 URL: https://github.com/trailbaseio/trailbase/releases/tag/v0.38.0

## 릴리스 노트

- 일부 auth API 로그에서 개인정보(JWT, 이메일)를 지웁니다. #318
  - JWT를 경로 파라미터에서 쿼리 파라미터 `?claim=`으로 옮깁니다. 사용자 정의 이메일 템플릿을 쓰고 있었다면 호환성이 깨질 수 있습니다. 템플릿이 `?claim=`으로 올바른 URL을 만드는지 확인하세요.
- 다중 인증(MFA) 계정이 이메일이나 사용자 이름을 바꿀 때 TOTP 코드를 요구합니다. 탈취한 토큰으로 계정을 빼앗는 공격을 막기 위해서입니다.
  - Auth UI만 쓰지 않고 `change_email`, `change_user` API를 코드에서 직접 호출하고 있었다면 MFA 계정에는 TOTP를 함께 넘겨야 합니다.
- 일부 브라우저에서 쿠키가 지워지지 않던 문제를 고칩니다(SameSite 정책 없음 + `secure:false`).
- 의존성을 업데이트했습니다.

전체 변경 내역: https://github.com/trailbaseio/trailbase/compare/v0.37.7...v0.38.0