# Bapsang

사랑하는 사람의 요리법과 추억을 기록하는 아카이빙 커뮤니티 서비스입니다.
이 저장소는 백엔드와 프론트엔드를 함께 관리하는 모노레포입니다.

## Apps

| App | Stack | README |
| --- | --- | --- |
| Backend | Java 21, Spring Boot 3, Gradle, MySQL, Redis | [apps/backend/README.md](apps/backend/README.md) |
| Frontend | Vanilla JavaScript, HTML, CSS, Express | [apps/frontend/README.md](apps/frontend/README.md) |

각 앱 README에는 실행 환경, 화면 자료, 아키텍처 설명처럼 앱 단위로 자주 바뀌는 내용을 둡니다.
루트 README는 GitHub 저장소 첫 화면에서 프로젝트 구조와 주요 문서로 이동하는 진입점 역할만 합니다.

## Repository Layout

```text
apps/
  backend/    Spring Boot backend application
  frontend/   Vanilla JS frontend and Express serving layer
docs/
  agent/      AI-assisted workflow notes and working agreements
```

## Local Development

저장소 루트에서 `.env.example`을 `.env`로 복사하고 `openssl rand -hex 32`로 만든 값을 `DB_PASSWORD`에, `openssl rand -base64 32`로 따로 만든 값을 `JWT_SECRET`에 넣습니다. `KEYCLOAK_ADMIN_USERNAME`에는 직접 정한 로컬 관리자 이름, `KEYCLOAK_ADMIN_PASSWORD`에는 별도로 생성한 값을 넣습니다. 빈 관리자 자격증명은 Compose 설정 단계에서 거부됩니다. 기존 MySQL 볼륨을 다시 사용할 때는 해당 계정에 설정된 비밀번호를 입력하세요. `docker compose -f compose.dev.yml up -d --wait`로 MySQL·Redis·Keycloak을 시작하고, `docker compose -f compose.dev.yml ps`에서 셋 모두 `healthy`인지 확인합니다. 기본 `local` 프로필은 루트의 `.env`를 읽어 MySQL(`127.0.0.1:13306/community`)과 Redis(`127.0.0.1:16379`)에 연결합니다. 포트가 겹치면 `.env`의 `DB_PORT` 또는 `REDIS_PORT`를 바꾸세요. 루트에서 `docker compose -f compose.dev.yml down`으로 종료하면 다음 실행에도 MySQL 데이터가 유지됩니다.

```bash
cd apps/backend
./gradlew bootRun
```

프론트엔드는 프론트엔드 앱 디렉터리에서 실행합니다.

```bash
cd apps/frontend
npm install
npm test
node server.js
```

## Local Keycloak (#25)

Keycloak은 개발 모드의 로컬 합성 회원 검증용입니다. 백엔드·프론트 인증 코드는 바꾸지 않습니다. 이미지 `26.8.2`와 digest를 고정하고 HTTP는 `127.0.0.1:18080`에만 공개합니다. 관리용 health 포트 `9000`은 호스트에 공개하지 않습니다. Compose healthcheck는 컨테이너 안에서 `/health/ready`의 HTTP 200을 검사합니다.

| 계약 | 기본값 |
| --- | --- |
| Realm | `bapsang-local` |
| Issuer (`iss`) | `http://localhost:18080/realms/bapsang-local` |
| 백엔드 access token audience (`aud`) | `bapsang-api` |
| 검증 전용 클라이언트 | `bapsang-local-smoke` (public, Code + PKCE S256) |
| 검증 callback | `http://127.0.0.1:18081/callback` (정확한 경로만 허용) |
| Access Token Lifespan | 300초 (5분) |
| SSO Session Idle / Max | 1,800초 (30분) / 36,000초 (10시간) |

프론트 공개 클라이언트/BFF 선택(D2)은 미결정입니다. smoke 클라이언트는 그 결정을 대신하지 않습니다. realm의 Direct Access Grants와 Implicit Flow는 꺼져 있고, API 클라이언트는 bearer 전용입니다. 이미 발급한 access token은 세션 로그아웃 뒤에도 만료까지 유효할 수 있습니다.

### Realm과 합성 사용자 확인

1. `http://localhost:18080/admin/`에서 `.env`의 로컬 관리자로 로그인합니다. realm 선택기에서 `bapsang-local`을 고릅니다.
2. Users에서 `synthetic-a`, `synthetic-b`를 각각 열어 ID를 아래 표와 비교합니다. Credentials → Set password에서 **각각 새로 생성한 로컬 비밀번호**를 설정하고 Temporary는 Off로 둡니다. 가져오기 파일에는 비밀번호가 없습니다.
3. Clients에서 `bapsang-local-smoke`의 Standard flow On, Direct access grants Off, Implicit flow Off, PKCE method S256을 확인합니다.
4. 아래 discovery 문서의 `issuer`가 표와 정확히 같은지 확인합니다. `localhost`와 `127.0.0.1`은 issuer 문자열로 서로 다릅니다.

```bash
curl -fsS http://localhost:18080/realms/bapsang-local/.well-known/openid-configuration
```

| 사용자 | 합성 이메일 (자동 연결에 사용하지 않음) | Keycloak ID = `sub` |
| --- | --- | --- |
| `synthetic-a` | `synthetic-a@example.invalid` | `00000000-0000-4000-8000-000000000025` |
| `synthetic-b` | `synthetic-b@example.invalid` | `00000000-0000-4000-8000-000000000026` |

기존 백엔드를 실행한 뒤 `POST /api/v1/auth/users`에 `email`, `password`, `nickname`, 선택값 `profileImageKey`를 보내 A·B를 각각 가입시킵니다. 비밀번호는 기존 API 규칙(8~20자, 영문·숫자·특수문자)에 맞춰 별도로 생성하고 닉네임은 `syntheticA`, `syntheticB`를 사용합니다. 가입 HTTP 201의 `userId`(내부 ULID)를 기록하고 같은 이메일·비밀번호로 `POST /api/v1/auth/tokens` 로그인 HTTP 201을 확인합니다. 이 레거시 경로는 그대로 유지됩니다.

#26의 로컬 연결 절차에서 **검증된 issuer + 위 subject + 가입 응답 userId**를 명시적으로 시드합니다. Keycloak UUID를 내부 ULID로 바꾸거나 이메일이 같다는 이유로 연결하지 않습니다. 이 이슈는 연결 테이블이나 연결 행을 만들지 않습니다.

### 브라우저에서 Code + S256 검증

Node.js 20.12 이상에서 저장소 루트의 다음 명령을 실행하고, 출력된 로컬 주소를 브라우저로 엽니다.

```bash
node --env-file=.env scripts/keycloak-smoke.mjs
```

A의 로컬 비밀번호로 로그인하면 `PASS`와 issuer·subject·audience·300초 수명이 표시됩니다. 명령을 다시 실행해 B도 확인합니다. A의 재인증 화면이 뜨면 Restart login으로 사용자를 바꿉니다. 도구는 discovery, state, S256 코드 교환, 서명, issuer/audience/만료, ID token nonce와 subject를 검사합니다. access/refresh/ID token은 메모리에서만 다루고 출력하거나 저장하지 않습니다. 성공 후 서버는 종료되며 대기 시간은 10분입니다. 테스트 탭은 닫아도 됩니다.

### 포트 변경·재생성·격리 검증

- `.env`의 `KEYCLOAK_PORT`를 바꾸면 issuer도 `http://localhost:<포트>/realms/bapsang-local`로 바뀝니다. #26의 issuer 설정·연결 시드도 그 값과 맞춰야 합니다.
- `KEYCLOAK_SMOKE_PORT`는 callback의 포트입니다. Compose가 realm import에 주입하며 검증 스크립트도 같은 `.env`를 읽습니다. 포트 변경 시 해당 프로젝트의 Keycloak 컨테이너를 재생성합니다.
- Keycloak의 개발 DB는 컨테이너 내부에만 있습니다. `stop`/`start`에는 유지되지만 `down` 후 `up` 또는 컨테이너 재생성 시 관리자·수동 비밀번호·세션·서명 키가 사라집니다. `.env`의 관리자로 다시 로그인해 위 Credentials 절차를 반복하세요. fixture의 사용자 ID는 그대로 재현되지만 기존 토큰은 폐기하고 새로 받습니다. MySQL·Redis의 named volume은 이 정책과 별개로 유지됩니다.
- 기존 realm에는 startup import가 덮어쓰지 않으므로 realm JSON을 바꿨다면 해당 Keycloak 컨테이너를 재생성해야 합니다. 운영 데이터에 이 절차를 적용하지 않습니다.
- 격리 검증은 새 `.env` 파일에 새 비밀값과 미사용 DB/Redis/Keycloak/smoke 포트를 지정한 뒤 `docker compose --env-file <로컬 파일> -p <새 프로젝트 이름> -f compose.dev.yml up -d --wait`로 합니다. 모든 후속 Compose 명령에 같은 파일과 프로젝트 이름을 사용하세요. 백엔드 실행 시에도 그 파일의 DB/Redis/JWT 값을 환경변수로 전달하고 별도 `SERVER_PORT`를 씁니다. 검증 스크립트는 `node --env-file=<로컬 파일> scripts/keycloak-smoke.mjs`로 실행합니다.
- `docker compose ... port keycloak 8080`은 `127.0.0.1:<포트>`여야 합니다. 종료는 같은 프로젝트의 `down`만 사용하며 다른 서버·볼륨을 조작하지 않습니다. `.env`, 비밀번호, 토큰, 전체 realm export는 커밋하지 않습니다.

참고: [컨테이너](https://www.keycloak.org/server/containers), [healthcheck](https://www.keycloak.org/observability/health), [startup import](https://www.keycloak.org/server/importExport), [OIDC grant](https://www.keycloak.org/securing-apps/oidc-layers).

## Documentation

- [Backend architecture](apps/backend/docs/ARCHITECTURE.md)
- [Backend design](apps/backend/docs/BACKEND_DESIGN.md)
- [Agent workflows](docs/agent/WORKFLOWS.md)
- [Refactoring principles](docs/agent/REFACTORING_PRINCIPLES.md)
