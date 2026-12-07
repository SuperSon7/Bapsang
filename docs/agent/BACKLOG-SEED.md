# 첫 스프린트 Issue 후보

세팅하면서 레포를 읽다 발견한 것들. Claude(tech-lead)에게 "BACKLOG-SEED.md를 issue-spec 스킬로 Issue로 만들어"라고 하면 된다.

## 1. 루트 CI가 없다 (최우선)
- 현재: `apps/backend/.github/workflows/`, `apps/frontend/.github/workflows/`에 워크플로우가 있지만, GitHub Actions는 **레포 루트의 `.github/workflows/`만 실행**한다. 모노레포로 합친 뒤 PR에서 테스트가 돌지 않는다.
- 목표: 루트 `.github/workflows/ci.yml` — PR에서 바뀐 앱만 테스트(`paths` 필터), 백엔드 `./gradlew test`(Java 21), 프론트 `npm ci && npm test`.
- 이 파이프라인이 "기계 검사가 먼저" 원칙의 전제 조건이다.
- 라벨 제안: `impl:codex`, `review:claude`, `needs-human`(배포 워크플로우 정리는 Human Checkpoint)

## 2. 로컬 개발 환경이 없다
- 현재: `apps/backend/docker-compose.yml`은 ECR 이미지만 띄운다. MySQL/Redis 로컬 구성이 없고, 프론트 `server.js`에는 `/api` 프록시가 없어 로컬에서 프론트와 백엔드를 붙일 수 없다(운영은 nginx가 처리).
- 목표: 루트 `compose.dev.yml`(MySQL, Redis) + 프론트 개발 모드 `/api/v1` 프록시. `.env.example` 정리.
- 효과: 디자인 검수 에이전트가 데이터가 있는 화면을 볼 수 있게 된다.
- 라벨 제안: `impl:codex`, `review:claude`

## 3. 디자인 토큰 정리 (apps/frontend/DESIGN.md 4·5절)
- 하드코딩 색상을 토큰으로 교체, `--warning-red` 통합, 타이포/간격 스케일 도입, 브레이크포인트 3개로 수렴.
- 한 번에 하지 말고 화면 단위로 쪼갠다(예: 3-1 공통 컴포넌트, 3-2 인증 화면, 3-3 글 화면).
- 라벨 제안: `design`, `impl:codex`, `review:claude`

## 4. WORKFLOWS.md의 Good targets (기존 문서에 있던 것)
- 백엔드: 토큰 수명주기(refresh rotation/logout) 테스트, 좋아요 캐시–DB 동기화 테스트
- 프론트: API 클라이언트 응답 처리, auth refresh 흐름, 댓글 렌더링
- 동작 테스트 추가 Issue를 먼저, 구조 리팩터링 Issue는 그다음에.

## 5. 기타 발견
- `apps/frontend/package.json`의 `name`/`repository`가 예전 레포(`3-vani-kim-community-fe`)를 가리킨다.
- `docs/agent/WORKFLOWS.md`가 참조하는 `docs/agent/examples/comment-refactoring.md`가 없다(.gitignore에 `comment-refactoring.md`가 있음).
