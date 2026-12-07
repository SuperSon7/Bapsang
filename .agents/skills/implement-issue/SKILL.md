---
name: implement-issue
description: Developer 역할의 Bapsang 진입점. GitHub Issue 하나를 현재 worktree 브랜치에서 구현해 PR까지 올릴 때 사용. Issue의 mode 라벨에 따라 deliver-task 또는 learn-and-build로 진행하고, 이 스킬은 Bapsang 고유 규칙(멈춤 조건, 검증 명령, PR 형식)을 더한다.
---

# Issue 구현 (Bapsang 진입점)

이 스킬은 **진행 방식**을 새로 정의하지 않는다. 진행은 개인 스킬이 맡고, 여기서는 Bapsang 규칙만 더한다.

## 0. Issue와 모드 확인
1. Issue 번호: (1) 사용자가 준 번호 (2) 현재 브랜치 이름의 숫자(`git branch --show-current`) (3) `gh pr view --json closingIssuesReferences`. 못 찾으면 묻고 멈춘다.
2. `gh issue view <번호> --comments`로 본문, 수용 기준, 화면 스펙 코멘트를 모두 읽는다.
3. 모드 라벨로 진행 스킬을 고른다.
   - `mode:delivery` (라벨이 없으면 기본값) → **`deliver-task`** 스킬을 따른다.
   - `mode:portfolio` → **`learn-and-build`** 스킬을 따른다. 사람의 설계 판단과 실험 해석이 필요하므로 혼자 끝까지 진행하지 않는다. 학습 근거는 `docs/learning/<이슈번호>/`.
   - `design` 라벨이 함께 있고 Codex에서 실행 중이면 UI 작업 부분은 **`design-director`** 흐름으로 진행한다(impeccable → emil-design-eng → web-design-guidelines). 기준은 Issue의 화면 스펙과 `apps/frontend/DESIGN.md`.
   - 위 스킬이 스킬 목록에 없으면 `.agents/shared-skills/<스킬명>/SKILL.md`를 직접 읽고 따른다. `design-director`는 Codex에만 있으므로 다른 도구라면 화면 스펙과 DESIGN.md 기준으로 구현하고 PR에 "design-director 미적용"을 적는다.
4. Codex에서 실행 중이면 시작할 때 **`token-usage-log`**로 기준점을 잡고, PR을 올린 뒤 기록한다.

## 1. 멈춤 조건 (구현하지 말고 Issue에 코멘트 후 종료)
- 수용 기준이 없거나 서로 모순됨 → `needs-spec`
- `needs-human` 라벨이 있음
- `docs/agent/WORKFLOWS.md`의 Human Checkpoints(삭제, DB 스키마, 인증/토큰 저장 방식, 프레임워크 교체, 배포/클라우드 구조, 대규모 의존성 업그레이드)에 해당하는 변경이 필요함

## 2. Bapsang 구현 규칙
- `docs/agent/WORKFLOWS.md`의 TDD-Lite와 `docs/agent/REFACTORING_PRINCIPLES.md`를 따른다. 동작 수정과 구조 정리를 한 PR에 섞지 않는다.
- 읽는 순서: 컨트롤러/API 진입점 → 서비스 → 레포지토리, 필요한 만큼만.
- UI는 `apps/frontend/DESIGN.md` 토큰(`public/global.css`의 CSS 변수)만 쓴다. 하드코딩 색상/간격 금지. Vanilla JS 유지(`apps/frontend/gemini.md`).
- 검증 명령 (실패를 테스트 수정으로 덮지 않는다. 못 돌렸으면 PR에 이유를 적는다):
  - 백엔드: `apps/backend`에서 `./gradlew test` (먼저 영향받는 테스트만: `./gradlew test --tests '<클래스명>'`)
  - 프론트엔드: `apps/frontend`에서 `npm test`

## 3. PR
- 커밋: `<type>(<scope>): <요약>` (예: `fix(comment): validate parent belongs to target post`). 테스트 커밋과 구현 커밋은 나눌 수 있으면 나눈다.
- 본문은 `.github/PULL_REQUEST_TEMPLATE.md` 형식. "연관 이슈"에 `Closes #번호`, "작업 내용"에 수용 기준 체크리스트, "PR Point"에 리뷰어가 볼 위험 지점, "스크린샷"에 UI 캡처 파일 이름.
- Codex라면 커밋·푸시·PR 생성은 GitHub 플러그인의 `yeet`을 써도 된다. 단 draft PR로 올리고 main에 직접 push하지 않는다.
- Issue의 `review:*` 라벨을 PR에 옮긴다. 변경이 400줄을 넘으면 PR을 올리지 말고 쪼개는 방법을 Issue에 제안한다.

## 4. PR 이후
- CI 실패: Codex는 `gh-fix-ci` 스킬로 고친다.
- 리뷰 지적 반영: Codex는 `gh-address-comments` 스킬로, 사람이 반영하라고 지정한 지적(오르카 diff 코멘트 또는 PR 코멘트)만 고친다. 리뷰 코멘트 전체를 자동 반영하지 않는다.
