# #25 로컬 Keycloak 검증 기록

- 작성: Codex의 구현·실험 기록(AI 지원). 소유자의 학습 해석·핵심 설명은 **대기**.
- 기준: PR #20 `e750c9a`, #25 `mode:portfolio`, 상위 #24의 로컬 1단계와 D1 결정.
- 결정 출처: #25 작업 지시와 코디네이터 응답(2026-12-09). 임시 저장소, 제안한 issuer/audience/subject, smoke 전용 public PKCE를 허용하고 학습 해석 대기 상태로 draft PR 완료를 허용했다. D2는 미결정이다.

## 설계 비교와 미완료 체크포인트

realm JSON을 컨테이너 시작 시 가져오면 합성 사용자·클라이언트를 재현할 수 있다. named volume을 쓰면 수동 비밀번호가 남지만 기존 realm은 startup import로 갱신되지 않는다. 컨테이너 내부 개발 DB를 쓰면 재생성 때 비밀번호·세션·키가 사라지는 대신 fixture가 다시 적용된다. 이번 로컬 환경에는 후자를 적용하고 비밀번호 재설정 절차를 README에 남겼다.

오너의 예상·선택 이유·실험 해석을 대신 작성하지 않았다. 남은 자기 설명: “realm fixture 재현과 수동 자격증명 보존 중 무엇을 우선했고, 재생성이 기존 토큰과 연결 시드에 어떤 영향을 주는가?”

## 실제 실험 (2026-12-09, Windows / Docker Desktop)

새 Compose 프로젝트 `bapsang-issue25-20261209`, 새 MySQL·Redis 볼륨, 새 테스트 비밀값을 사용했다. 호스트 포트는 DB 23325 / Redis 26325 / Keycloak 28025 / callback 28026 / backend 28027이며 기존 서버·볼륨에는 접근하지 않았다. 비밀값과 원본 토큰은 이 기록에 포함하지 않는다.

| 검사 | 관찰 결과 |
| --- | --- |
| `docker compose --env-file <로컬 파일> -p bapsang-issue25-20261209 -f compose.dev.yml config --quiet` | 유효한 설정 성공; 관리자 비밀번호를 비우면 기동 전 오류 |
| 같은 Compose 인자로 `up -d --wait` / `ps` / `port keycloak 8080` | 세 서비스 healthy, `127.0.0.1:28025`; 관리 health 포트 미공개 |
| discovery·Admin API의 fixture 조회 | issuer `http://localhost:28025/realms/bapsang-local`, A/B 고정 subject, realm의 8개 클라이언트 모두 direct/implicit Off |
| smoke 클라이언트에 password grant 요청 | HTTP 400 `unauthorized_client` |
| Authorization Code 요청에서 PKCE challenge 제거 | `invalid_request` callback, 코드 발급 거부 |
| 초기 smoke default scope에서 `basic` 누락 | 코드 교환 뒤 nonce/subject 단계 실패; `basic` scope 추가 후 A/B 모두 성공 |
| Keycloak만 `up -d --force-recreate --no-deps --wait keycloak` | A/B ID 재현, 수동 자격증명 0개 확인 후 새로 설정 |
| `node --env-file=.env scripts/keycloak-smoke.mjs`, Orca 브라우저에서 A/B 로그인 | 둘 다 Code + S256 성공, access/ID 서명·issuer·audience·nonce·subject 확인, access 수명 300초 |
| Java 21 `gradlew.bat bootJar --no-daemon`, 격리 local 백엔드 기동 | 빌드·기동 성공, A/B 각각 가입 201·레거시 로그인 201 |
| Java 21 `gradlew.bat test --no-daemon` | 24개 통과; `SPRING_DATA_REDIS_PORT=26325`, AWS 로컬 더미 자격증명 사용 |

`basic` scope가 `sub` mapper를 제공한다는 사실은 [Keycloak 업그레이드 문서](https://www.keycloak.org/docs/latest/upgrading/)와 대조했다. 사용자 연결 검증에 필요한 claim을 실제 토큰으로 검사해야 한다는 구현상 근거이며, 오너의 학습 결론으로 간주하지 않는다.

## 범위와 한계

300초 설정과 발급된 `exp - iat`를 확인했다. 로그아웃 이후 만료까지 기다리는 실험, #26 연결 테이블·보호 API, #27 프론트 인증 흐름은 이 이슈에서 검증하지 않았다. 프론트 코드는 바꾸지 않아 Jest는 실행하지 않았다. GitGuardian 원격 결과는 draft PR의 검사 상태를 기준으로 보고하며, 선행 PR #20의 기존 경보는 이 변경에서 해결했다고 주장하지 않는다.

검증 후 소유 PID의 백엔드·smoke 서버·브라우저 탭을 종료하고 해당 Compose 프로젝트만 `down`했다. 검증용 MySQL·Redis 볼륨은 삭제하지 않았다.
