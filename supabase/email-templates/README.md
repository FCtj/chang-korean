# Supabase 메일 문구 (한국어 · English · ພາສາລາວ)

Supabase → **Authentication → Emails → Templates** 에서 붙여 넣기. 보내는 곳은 Resend SMTP (no-reply@needslab.co.kr).

| 템플릿 | 제목 (Subject) | 내용 (Message body) |
|---|---|---|
| Confirm signup | `[Chang] 메일 확인 · Confirm your email · ຢືນຢັນອີເມວ` | `confirm-signup.html` 전체 |
| Reset Password | `[Chang] 비밀번호 바꾸기 · Reset your password · ປ່ຽນລະຫັດຜ່ານ` | `reset-password.html` 전체 |

- `{{ .ConfirmationURL }}` 는 Supabase 가 채우는 자리 — 지우지 말 것.
- 로고 그림 = https://needslab.co.kr/ko/icon-192.png (사이트에 있는 앱 아이콘).
- 앱(src/backend.ts)은 메일 가입 · 비밀번호 잊음만 씀 — Magic Link · Change Email 템플릿은 안 씀.
