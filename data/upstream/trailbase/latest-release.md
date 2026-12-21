# TrailBase v0.38.0

- Published at: 2026-12-16T19:50:54Z
- Release URL: https://github.com/trailbaseio/trailbase/releases/tag/v0.38.0

## Release notes

- Strip PII (JWTs and email) from some auth API in logs #318.
  - Moves JWTs from path parameters into query parameters: `?claim=`. This may be breaking change, if you were using custom email templates. Make sure your templates construct valid URLs using `?claim=`.
- Require TOTP code for multi-factor accounts when changing email or username to prevent against takeovers with stolen tokens.
  - If you were using `change_email` and `change_user` APIs progrmatically - rather than just using the Auth UI - you'll have to pass TOTPs for MFA accounts.
- Fix cookie un-setting for some browsers: no-same-site-policy + secure:false.
- Update dependencies


**Full Changelog**: https://github.com/trailbaseio/trailbase/compare/v0.37.7...v0.38.0