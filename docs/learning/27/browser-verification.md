# #27 local Code + PKCE verification

AI implementation/experiment evidence, 2026-12-09. D2 is the owner's
[recorded decision](https://github.com/SuperSon7/Bapsang/issues/24#issuecomment-7553254077).
Owner experiment interpretation and final explanation remain pending.

Drafts: [realm #34](https://github.com/SuperSon7/Bapsang/pull/34),
[session #35](https://github.com/SuperSon7/Bapsang/pull/35),
[API #36](https://github.com/SuperSon7/Bapsang/pull/36),
[MPA/UI #37](https://github.com/SuperSon7/Bapsang/pull/37).

## Scope and reproduction

Frontend stack is based on PR #22 (`6f7a086`), with separate session, API, and
MPA/UI slices; realm client is based on PR #30 (`5d74a86`). Dependencies are not
copied into those PR diffs. An isolated verification worktree combines PR #33
(`6a6b9ad`), #30 and the new realm client; the frontend runs from this issue tree.
Compose project `bapsang-issue27-20261209` uses fresh synthetic credentials and
volumes: MySQL 23327, Redis 26328, Keycloak 28030, frontend 28031, backend 28032.
Only local profiles, the explicit flag, and synthetic AWS signing values are used.
No cloud resources, uploads, deployment or PR merges are part of this verification.

Run the #30 Compose stack with the realm-client slice, set the same exact
`FRONTEND_ORIGIN=http://localhost:28031` in Compose and frontend, enable the #33
backend and explicitly link synthetic A/B subjects to their existing users.
Frontend: `NODE_ENV=development`, `KEYCLOAK_ENABLED=true`, `PORT=28031`,
`KEYCLOAK_ORIGIN=http://localhost:28030`, `BACKEND_URL=http://127.0.0.1:28032`.
Flag-off/default and production preserve legacy auth; production ignores the flag.

## Observed results

| Check | Observed result |
| --- | --- |
| Keycloak client | Public, Code + S256, no direct/implicit grants; missing PKCE rejected, password grant 400, unregistered redirect 400 |
| Exact redirects | `/auth/callback`, `/auth/silent-check-sso.html`; logout `/login`, all under the configured origin |
| Unlinked A | Real login returned T004 and stable explained login page; no automatic retry loop |
| Linked A | Login → `/user/me` populated synthetic email/nickname; full reload restored the same user through IdP SSO |
| MPA navigation / own edit | Navigated to own edit, changed title in the browser, saved successfully, and saw the changed title on the detail page with owner controls |
| Concurrent natural expiry | Waited for real 300-second access expiry; three `/users/me` requests succeeded, exactly one token-endpoint refresh observed |
| RP logout | Header action and confirmation submitted POST with ID hint; returned to exact `/login`; another in-memory probe's refresh was rejected |
| Issued bearer after logout | Still HTTP 200 with 81 seconds remaining; the same access later returned HTTP 401 T002 at natural expiry; total `exp - iat` was 300 seconds |
| Protected access after logout | `/user/me` and direct edit returned to login; no edit-page alert overriding the auth guard |
| Refresh failure | A pre-logout document's expired session failed refresh and moved to login |
| Other owner's edit | A attempted B's edit: HTTP 401 E401-1 retained, explicit ownership login message, B title unchanged |
| Persistence | Web Storage token count 0; no app auth cookie names; IndexedDB and Cache Storage counts 0; JWT-like values in owned frontend/backend logs 0 |
| Layout | 375×812 and 1440×1000 login renders inspected; document width equals viewport, button height 53px, no horizontal overflow |

Filter errors use `code`; MVC ownership errors use `errorCode`. Both are handled
without changing the backend status or D6's forced-login semantics. A once-only
redirect preserves the first reason. Refresh completion after logout cannot
restore tokens or replace the RP logout navigation. BFCache restoration reloads.

## UI and security review

| Before | After | Why |
| --- | --- | --- |
| White local-button label on orange (2.8:1) | Existing `--text-color` on the same primary token | Improve contrast within the incumbent palette; legacy button unchanged |
| No local login feedback | Disabled preparation/navigation state, live status, retry connection action | Explicit progress and recovery; no new animation |

`design-director` used scoped Impeccable context/craft, Emil interaction review,
and current Vercel interface guidance. The detector flagged inherited login
colors; the new local button was repaired using existing tokens. No layout or
design-system overhaul. Screenshots: [375px](screenshots/login-375.png),
[1440px](screenshots/login-1440.png).

All access/refresh/ID tokens live in the adapter's JS memory. The only persisted
auth-adjacent data are temporary PKCE verifier/state/nonce metadata and a validated
same-origin return path, never tokens. RP logout sends the ID hint in a temporary
POST form, removes it and clears memory. IdP session cookies enable restoration.
Active same-origin XSS and third-party scripts can still act with a live session;
memory storage is not XSS isolation. Browser policy must allow this local silent
SSO iframe; tracking-policy variants were not independently tested.

## Existing limitation found

The unchanged backend `PostService.updatePost` calls S3 presigning with a null
image key and returns 500 for an image-less fixture. Own-edit success above used
a synthetic non-null image key with dummy signing credentials; no upload was
performed. This is a pre-existing backend issue, not fixed or hidden by changing
its tests. Owner review should track it separately. #14 had no merged tests;
the new legacy baseline covers its requested branches without closing #14.

Checks: frontend Jest 52/52 and isolated backend Gradle 34/34 passed, as did
`bootJar` and `git diff --check`. Cleanup stopped only recorded
owned server PIDs and this Compose project; verification volumes are retained.

## 승인된 P1 수정 후 통합 검증 (2026-12-09)

**사용자 영향** 로그인 후 정상 글 경로와 쿼리를 유지합니다. 이미지 발급 요청은 설정된 이미지 서버로 전달하며 밥상 Keycloak 토큰을 붙이지 않습니다.

**원인** 복귀 경로를 문자열로 바꾼 뒤 최종 이동 주소를 확인하지 않았습니다. 공통 인터셉터는 이미지 클라이언트의 서버 주소까지 밥상 API 주소로 덮어썼습니다.

**수정** [#35 수정 커밋](https://github.com/SuperSon7/Bapsang/commit/f4ca17f11ee07e9fa5ac5355a1cca04bce3eb2cc)은 최종 내부 경로를 검증하고 잘못된 값은 메인으로 보냅니다.
[#36 수정 커밋](https://github.com/SuperSon7/Bapsang/commit/17e4a79782aa795bbee7f0494b521754eb6ce504)은 설정된 서버를 유지하고 명시적으로 허용한 밥상 API에만 토큰과 갱신 처리를 적용합니다.
각 브랜치에 수정·회귀 테스트 커밋 하나를 추가했습니다. 의존 변경은 일반 병합으로 #37에 반영했으며 강제 푸시하지 않았습니다.

**검증** 수정 전 새 회귀 테스트의 실패를 확인했습니다. 수정 후 Jest는 #35에서 24개, #36에서 47개, #37 통합에서 58개가 통과했습니다.
실제 Keycloak 로그인으로 본인 글 수정 화면에 도착했고 `draft=1&view=own` 쿼리는 새로고침 뒤에도 유지됐습니다.
메인 이동 뒤 인증 복원, RP 로그아웃, 로그아웃 후 보호 화면의 로그인 이동을 확인했습니다.

통제된 이미지 서버는 아래 세 요청을 받았습니다. Authorization과 Cookie 헤더는 모두 없었고 발급 결과의 origin도 테스트 서버와 일치했습니다.

| 메서드 | 테스트 서버가 받은 경로 |
|---|---|
| POST | `/uploads/presign` |
| POST | `/uploads/presign/temp` |
| POST | `/uploads/presign?category=POST_IMAGE` |

실제 브라우저 모듈에서 이미지 서버 origin만 임시 모듈로 바꿨습니다. 제품 파일과 운영 서버는 변경하거나 호출하지 않았습니다.
같은 브라우저에서 밥상 API의 프로필 조회도 성공했습니다. localStorage·sessionStorage 토큰 키와 앱 토큰 쿠키는 0개였습니다.
375px·1440px 로그인 화면에 가로 넘침이 없었으며 위 스크린샷을 갱신했습니다.

**코드 위치** 세션의 `safePath`, API의 `setupKeycloakInterceptors`, `api.js`의 audience 지정, 두 인증 테스트 파일을 확인하면 됩니다.

**검증 한계** 이미지 호출부는 기존 공통 인터셉터로 레거시 bearer를 사용했고 S3 PUT은 서명 URL을 사용합니다.
외부 이미지 서버의 구현과 Keycloak 수용 계약은 저장소에 없어 운영 이미지 발급·S3 업로드 성공은 검증하지 않았습니다.
로컬 모드의 이미지 인증 오류는 밥상 토큰 갱신이나 강제 로그아웃 없이 호출부에 전달합니다. 레거시 flag-off 인증 동작은 그대로입니다.
