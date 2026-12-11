# 합성 계정 콘솔 권한 검증 (#59)

기준은 #34 head `30fbec2`다. 고정 ID synthetic-a (`…0025`)와 synthetic-b (`…0026`)의 `clientRoles.account`에 `manage-account`만 명시한다. Keycloak 26.8.2의 이 복합 역할에는 `manage-account-links`가 포함된다. realm-management, 서비스 계정, 전역 기본 역할은 추가하지 않는다.

## 변경 경계

- realm 제품 변경은 두 사용자 매핑 2줄이다. 비밀번호는 계속 빈 배열이며 exact redirect, S256, 비활성 password/implicit/service grant, 300초 access token 계약은 유지한다.
- `node --test scripts/account-role-contract.test.cjs`는 승인된 매핑을 제거한 JSON이 #34와 완전히 동일한지 검사한다. client/global 설정 변경이 섞이면 실패한다.
- 이전 기본 realm에서 두 사용자 매핑은 없었고 콘솔 API는 401이었다. view-profile만 부여하는 비교 실험은 기본 account-console scope mapping을 통과하지 못했다. 이번 권한은 오너가 승인한 own-account 관리 범위다.

## 실제 검증

새 일회용 Keycloak 26.8.2 인스턴스에 **저장된 realm 파일을 읽기 전용으로 직접 마운트**해 `start-dev --import-realm`으로 가져왔다. 기존 볼륨을 사용하지 않았다. 두 사용자의 초기 역할은 import 직후 조회했으며, 검증 스크립트는 역할을 변경하지 않는다. 임시 비밀번호만 admin API로 설정한다.

| 항목 | A | B |
|---|---|---|
| 콘솔 로그인, own account API | 200 | 200 |
| 콘솔에서 /auth/callback → 앱 /index 복귀 | 통과 | 통과 |
| 다른 사용자 관리 API | 401 | 401 |
| master realm 관리 API | 401 | 401 |
| 콘솔 token account 역할 | manage-account, manage-account-links | 동일 |
| 앱 token audience / resource_access | bapsang-api / 없음 | 동일 |
| 앱 token 수명 | 300초 | 300초 |

같은 서버에 #34 원본을 별도 대조 realm으로 import해 전역 기본 역할의 composite 목록이 동일함을 확인했다. 대조 realm은 충돌 방지를 위해 이름과 사용자 ID만 별도로 생성했다. 대조 A/B의 역할 매핑은 비어 있다.

password grant 및 client_credentials는 차단됐고 /index authorization redirect는 400이었다. S256 challenge 누락은 302 callback의 `invalid_request`와 `code_challenge` 오류로 거부됐다. OAuth 오류 redirect를 따라간 앱의 200을 인증 성공으로 세지 않는다.

프런트는 #47을 포함한 검증 브랜치 `9da087e`의 Express(3398), Keycloak은 18098, 브라우저는 Edge/Playwright 1.63.0을 사용했다. Keycloak 로그인·콘솔·callback·앱 세션은 실제 동작이다. Bapsang `/users/me` 및 목록 API는 브라우저 fixture이므로 실제 Spring backend 연동 성공을 의미하지 않는다. 제품 UI·backend 코드는 이 PR에서 바꾸지 않는다.

## 재현

1. 일회용 Keycloak 26.8.2를 빈 저장소로 실행하고 `infra/keycloak/bapsang-local-realm.json`을 `/opt/keycloak/data/import/bapsang-local-realm.json`에 읽기 전용 마운트한다. `BAPSANG_FRONTEND_ORIGIN=http://localhost:3398`, `KEYCLOAK_SMOKE_PORT=18099`, `KC_HOSTNAME=http://localhost:18098`을 지정한다. bootstrap admin 이름은 `fixture-admin`으로, 비밀번호는 일회용 값으로 설정한다.
2. #47 포함 프런트를 `PORT=3398`, `KEYCLOAK_ENABLED=true`, `FRONTEND_ORIGIN=http://localhost:3398`, `KEYCLOAK_ORIGIN=http://localhost:18098`로 실행한다.
3. 저장소 밖 임시 JSON에 `{ "adminPassword": "...", "users": [{ "username": "synthetic-a", "password": "..." }, { "username": "synthetic-b", "password": "..." }] }`를 준비한다. `KEYCLOAK_TEST_CREDENTIALS`에 경로를, `PLAYWRIGHT_MODULE`에 Playwright 설치 경로를 지정한다.
4. 저장소 루트에서 `node --test scripts/account-role-contract.test.cjs`, `node scripts/verify-account-roles.cjs`를 실행한다. 기본 테스트 origin 외 환경은 `UI_BASE`와 `KEYCLOAK_TEST_ORIGIN`으로 지정한다.
5. `docs/agent/screenshots/issue-59/checks.json` 및 `synthetic-{a,b}-{console,returned}.png`를 확인한다. 임시 컨테이너·소유 서버·credential 파일만 정리한다.

임시 bootstrap admin은 테스트 준비용이며 저장된 realm에는 들어가지 않는다. 실제 사용자, 전역 기본 권한, 운영 설정을 변경하지 않는다.
