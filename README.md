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

저장소 루트에서 `.env.example`을 `.env`로 복사하고 `openssl rand -hex 32`로 만든 값을 `DB_PASSWORD`에, `openssl rand -base64 32`로 따로 만든 값을 `JWT_SECRET`에 넣습니다. 기존 MySQL 볼륨을 다시 사용할 때는 해당 계정에 설정된 비밀번호를 입력하세요. `docker compose -f compose.dev.yml up -d`로 MySQL과 Redis를 시작하고, `docker compose -f compose.dev.yml ps`에서 둘 다 `healthy`가 되면 아래 명령으로 백엔드를 실행합니다. 기본 `local` 프로필은 루트의 `.env`를 읽어 MySQL(`127.0.0.1:13306/community`)과 Redis(`127.0.0.1:16379`)에 연결합니다. 포트가 겹치면 `.env`의 `DB_PORT` 또는 `REDIS_PORT`를 바꾸세요. 루트에서 `docker compose -f compose.dev.yml down`으로 종료하면 다음 실행에도 MySQL 데이터가 유지됩니다.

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

## Documentation

- [Backend architecture](apps/backend/docs/ARCHITECTURE.md)
- [Backend design](apps/backend/docs/BACKEND_DESIGN.md)
- [Agent workflows](docs/agent/WORKFLOWS.md)
- [Refactoring principles](docs/agent/REFACTORING_PRINCIPLES.md)
