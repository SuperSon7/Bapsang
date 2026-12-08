# 오르카에서 돌리는 법

## 0. 처음 한 번 (체크리스트)

- [ ] CLI 로그인 확인: 터미널에서 `claude`, `codex`, `agy`(Antigravity CLI, Gemini 구독), `gh auth status` 각각 실행해 구독 계정으로 로그인돼 있는지
- [ ] 오르카에 레포 추가: Bapsang 폴더를 프로젝트로 등록
- [ ] 오르카 Settings → Repository: 이 레포의 setup 스크립트가 `orca.yaml`에서 읽히는지 확인 (`node scripts/agent/worktree-setup.mjs`)
- [ ] 오르카 Settings → Integrations: GitHub 연결 (Issue에서 바로 worktree 열기용)
- [ ] 라벨 만들기: `node scripts/agent/setup-labels.mjs`
- [ ] Codex GitHub 자동 리뷰: chatgpt.com/codex/settings/code-review 에서 이 레포의 Code review 켜기
- [ ] (선택) 오르카 모바일 앱 페어링: 회사에서 진행 상황 확인용
- [ ] 메인 체크아웃(레포 루트)에서 한 번: `node scripts/agent/sync-agents.mjs` → Claude가 스킬과 서브에이전트(tech-lead, designer, code-reviewer)를 보게 된다
- [ ] 첫 작업 1: 새 worktree(`docs/onboarding`)에서 `agy` 실행 → `/repo-onboarding` → 모노레포 `docs/ARCHITECTURE.md` PR 확인 후 머지
- [ ] 첫 작업 2: Claude에게 "tech-lead로 docs/agent/BACKLOG-SEED.md를 Issue로 만들어" → 루트 CI Issue부터 진행

## 1. 오르카 Quick Commands (Settings → Quick Commands에 등록)

오르카의 Windows 터미널은 cmd라서 **큰따옴표**를 쓴다(cmd는 작은따옴표를 따옴표로 인식하지 않는다). PowerShell 터미널로 바꿨다면 `$`가 변수로 해석되지 않게 작은따옴표로 바꾼다.

| 이름 | 명령 | 언제 |
|---|---|---|
| **매니저 시작 (Codex)** | `codex "$team-manager ready 이슈 진행해"` | 팀을 돌릴 때 (기본) |
| 스펙 (Claude) | `claude "tech-lead 서브에이전트로 이 브랜치의 Issue 스펙을 issue-spec 스킬대로 점검하고 보강해"` | Issue를 열고 구현 전 |
| 화면 스펙 (Claude) | `claude "designer 서브에이전트로 이 브랜치 Issue의 화면 스펙을 써"` | `design` 라벨일 때 |
| 구현 (Codex) | `codex "$implement-issue 이 브랜치의 Issue를 구현하고 PR을 올려"` | 스펙 확정 후 |
| 구현 (Claude) | `claude "/implement-issue"` | `impl:claude` 라벨일 때 |
| CI 수정 (Codex) | `codex "$gh-fix-ci 이 브랜치 PR의 실패한 체크를 고쳐"` | PR의 CI가 빨간불일 때 |
| 리뷰 반영 (Codex) | `codex "$gh-address-comments 내가 지정한 리뷰 지적만 반영해"` | 반영할 지적을 골라 둔 뒤 |
| 토큰 기록 (Codex) | `codex "$token-usage-log 오늘 여기까지"` | 작업을 끝낼 때 (Issue 시작·끝은 implement-issue가 자동으로 부름) |
| 코드 리뷰 (Claude) | `claude "code-reviewer 서브에이전트로 이 브랜치의 PR을 리뷰해"` | Codex가 PR을 올린 뒤 |
| 코드 리뷰 (Codex) | `codex "$code-review 이 브랜치의 PR을 리뷰해"` | Claude가 PR을 올린 뒤 (GitHub 자동 리뷰를 켰으면 생략) |
| 디자인 검수 (agy) | `agy` 실행 후 `/design-review` | `design` 라벨 PR, 앱을 띄운 상태에서 |
| 2차 리뷰 (agy) | `agy` 실행 후 `/code-review 2차 리뷰` | `risky` 라벨 PR |
| 영향 분석 (agy) | `agy` 실행 후 `/impact-analysis` | `risky` 라벨 PR |
| 프론트 실행 | `cd apps/frontend; node server.js` | 디자인 검수 전 (http://localhost:3000) |
| 화면 캡처 | `node scripts/agent/capture.mjs` | 디자인 작업 전후 |
| 리뷰 성적 | `node scripts/agent/review-stats.mjs` | 주 1회 |

> agy(Antigravity CLI)는 `.agents/skills/`의 스킬 이름을 슬래시 명령으로 만든다. 슬래시 명령은 **agy 안에서** 입력한다. 셸 프롬프트(`C:\...>`)에 치면 "인식할 수 없는 명령"이 뜬다.
>
> **오르카 Agent Permissions를 Yolo로 두면** 오르카가 권한 생략 옵션을 작은따옴표로 감싸 붙이는데, cmd 터미널에서는 그 따옴표가 그대로 넘어가 agy가 "unexpected argument"로 종료될 수 있다. 처음에는 Manual로 두고, Yolo를 쓰려면 오르카 터미널을 PowerShell로 바꾼다.

## 2. 기본 방식: 매니저에게 맡기기

1. 오르카에서 **메인 Bapsang worktree**의 터미널을 연다.
2. `codex` 실행 → `$team-manager ready 이슈 진행해`
3. 매니저가 진행할 Issue 목록과 단계별 담당을 보여준다 → "진행"이라고 답한다.
4. 매니저가 Issue마다 새 worktree에 worker를 띄운다: (화면 스펙 Claude) → 구현 Codex → 리뷰 Claude → (디자인 검수 agy). 오르카 화면에 worktree와 터미널이 하나씩 생기는 게 보인다.
5. 사람이 할 일은 매니저가 물을 때만: 반영할 리뷰 지적 고르기, 머지, `mode:portfolio`·`needs-human` Issue 처리. 오르카 모바일 앱으로 알림을 받으면 회사에서도 답할 수 있다.

**매니저를 쓰기 전에 한 번:**
- GitHub에서 main 브랜치 보호(PR 없이 push 금지)를 켠다. 에이전트가 실수해도 main은 안전하다.
- 매니저가 띄운 worker는 권한 확인 창에서 멈출 수 있다. 매니저는 레포 안 작업(테스트, 커밋, draft PR)만 대신 승인하고, 나머지는 사람에게 넘긴다. 더 자동으로 돌리고 싶으면 오르카 터미널을 PowerShell로 바꾼 뒤 Agent Permissions를 Yolo로 올린다(main 보호가 켜져 있을 때만).
- 한도: 매니저는 한 번에 Issue 2개, 실행당 4개까지만 진행한다. 매니저를 Claude로 바꾸고 싶으면 `claude` → "/team-manager"로 실행하면 된다(Claude 한도를 더 쓴다).

## 3. 수동 방식: 단계를 직접 넘기기 (매니저가 막혔을 때, 흐름을 익힐 때)


1. 오르카에서 GitHub Issue를 골라 worktree를 연다 → setup 스크립트가 스킬 동기화, `apps/*/.env` 복사, 프론트 의존성 설치를 한다.
2. 스펙이 부실하면 **스펙 (Claude)**. `design` 라벨이면 **화면 스펙 (Claude)**.
3. **구현 (Codex)** → PR이 올라온다.
4. CI가 실패하면 같은 Codex 세션에 "CI 실패 고쳐"라고만 지시한다. 리뷰로 넘기지 않는다.
5. CI 통과 후 **코드 리뷰 (Claude)**. 별도 세션을 새로 연다(구현 맥락을 모르는 상태가 핵심).
6. `design` 라벨이면 앱을 띄우고 **디자인 검수 (agy)**. `risky`면 **2차 리뷰**와 **영향 분석**.
7. 리뷰 지적 중 맞는 것만 오르카 diff에 코멘트로 달아 Codex 세션에 돌려보낸다. 리뷰 코멘트에는 👍/👎를 단다.
8. 사람이 머지하고 오르카에서 worktree를 정리한다.

**portfolio Issue는 내가 있을 때만 연다.** `learn-and-build`는 설계 선택과 실험 해석에서 내 답을 기다린다. 자기 전에 넘기는 건 `mode:delivery` Issue만.

**동시에 열어둘 worktree는 2~3개까지.** 한도가 있는 구독에서 그 이상은 리뷰 대기만 쌓인다.

## 4. 하루 리듬 (평일)

| 시간 | 누가 | 무엇을 |
|---|---|---|
| 퇴근 후 | 나 + Claude | 어제 PR 머지/반려, 백로그 정리, 다음 Issue 3~5개 스펙 (`ready` 라벨) |
| 자기 전 | 매니저(Codex) | `$team-manager ready 이슈 진행해` → 목록 확인 후 "진행" |
| 낮 (회사) | Codex, agy | 구현 진행, 모바일 앱으로 막힌 것만 확인 |
| 주말 | 나 + Claude | 회고(`retro`), 큰 리팩터링/디자인 개편, 리뷰 성적 보고 역할 재배치 |

## 5. 한도 관리

- 오르카의 사용량 표시로 Claude·Codex 리셋 시각 확인, agy는 세션 안에서 `/context`.
- Claude 한도가 바닥나면: 리뷰는 Codex `$code-review`로 임시 대체(같은 회사 리뷰라는 점을 PR에 표시), 기획은 대기.
- Codex 한도가 바닥나면: `impl:claude`로 바꾸지 말고 기다리는 게 기본. 급한 것만 Claude로.
- 긴 세션을 하나 유지하기보다 Issue마다 새 세션을 연다(컨텍스트가 작을수록 덜 소모).
