# 에이전트 역할 한눈에 보기

> 원칙 3개
> 1. **구현한 회사 ≠ 리뷰한 회사.** Codex가 만든 PR은 Claude가, Claude가 만든 PR은 Codex가 리뷰한다.
> 2. **각 모델은 잘하는 일에.** Claude는 판단(기획·설계·리뷰), Codex는 구현량, Gemini(Antigravity CLI `agy`)는 긴 컨텍스트와 이미지.
> 3. **기계 검사가 먼저.** 테스트·빌드가 실패한 PR은 LLM 리뷰로 넘기지 않는다.
> 4. **매니저가 넘기고, 사람은 결정만.** 매니저 AI가 Issue를 골라 worker를 띄우고 결과를 모은다. 사람은 진행 목록 확정, 반영할 리뷰 선택, 머지만 한다.

## 역할 배치표

스킬 출처 표시: **[B]** Bapsang 레포 스킬(`.agents/skills/`) · **[개인]** 내가 만든 스킬 · **[Codex]** Codex 내장/플러그인 · **[외부]** 외부 공개 스킬 · **[Orca]** 오르카 스킬

| 역할 | 도구 | 쓰는 스킬 | 전용 지시사항 | 부르는 법 | 산출물 |
|---|---|---|---|---|---|
| Tech Lead / PM | **Claude** | [B] `issue-spec`, `retro` | `tech-lead` 서브에이전트 | `claude` → "tech-lead로 #12 스펙" | Issue(수용 기준, 모드·담당 라벨), 회고 |
| Product Designer | **Claude** | [B] `design-spec` | `designer` 서브에이전트 | `claude` → "designer로 #12 화면 스펙" | 화면 스펙 코멘트, DESIGN.md 변경 제안 |
| Developer · delivery | **Codex** | [B] `implement-issue` → [개인] `deliver-task` + `token-usage-log` | AGENTS.md | `codex` → `$implement-issue` | 브랜치, 테스트, draft PR |
| Developer · portfolio | **Claude 또는 Codex** (내가 있을 때) | [B] `implement-issue` → [개인] `learn-and-build` | AGENTS.md | `claude` → "/implement-issue" | PR + `docs/learning/<이슈>/` 학습 근거 |
| Developer · UI | **Codex** | [개인] `design-director` → [외부] impeccable → emil-design-eng → web-design-guidelines | `apps/frontend/DESIGN.md` | `codex` → `$implement-issue` (`design` 라벨이면 자동) | UI 변경 PR |
| CI 수정 / 리뷰 반영 | **Codex** | [Codex] `gh-fix-ci`, `gh-address-comments`, `yeet` | — | 같은 Codex 세션에 "CI 고쳐" / "지정한 리뷰 반영해" | 추가 커밋 |
| Code Reviewer (Codex PR 담당) | **Claude** | [B] `code-review` | `code-reviewer` 서브에이전트 | `claude` → "code-reviewer로 PR #34 리뷰" | PR 코멘트 `## 리뷰 결과` |
| Code Reviewer (Claude PR 담당) | **Codex** | [Codex] `review-agent` + [B] `code-review` 출력 형식, GitHub 자동 리뷰 | AGENTS.md → Code Review Rules | `codex` → `$code-review` 또는 GitHub 자동 | PR 코멘트 |
| Design Reviewer | **Gemini (agy)** | [B] `design-review` + [외부] `web-design-guidelines` | 스킬이 곧 슬래시 명령 | `agy` → `/design-review PR 34` | PR 코멘트 + 스크린샷 |
| 레포 분석 (온보딩) | **Gemini (agy)** | [B] `repo-onboarding` | 〃 | `agy` → `/repo-onboarding` | `docs/ARCHITECTURE.md` PR |
| 영향 분석 / 2차 리뷰 | **Gemini (agy)** | [B] `impact-analysis`, `code-review` | 〃 | `agy` → `/impact-analysis PR 34`, `/code-review PR 34 2차 리뷰` (`risky` PR만) | PR 코멘트 |
| UI 시안 | **Gemini (agy)** | [B] `ui-draft` | 〃 | `agy` → `/ui-draft #12` | `drafts/12-*.html` |
| **매니저 (코디네이터)** | **Codex** (교체 가능) | [B] `team-manager` + [Orca] `orchestration` | — | 메인 worktree에서 `codex` → `$team-manager` | worker 디스패치, 진행 보고, 사람 결정 요청 |
| 최종 결정 / 머지 | **나** | — | — | GitHub / 오르카 | 머지, 모드 확정, `needs-human` 처리 |

## 모드 (Issue 라벨)
| 라벨 | 진행 스킬 | 언제 | 사람 개입 |
|---|---|---|---|
| `mode:delivery` (기본) | `deliver-task` | 빨리 고치면 되는 버그, 정리, 문서 | 리뷰·머지만 |
| `mode:portfolio` | `learn-and-build` | 면접에서 설명할 소재(인프라, CI/CD, 캐시, 인증) | 설계 선택, 실험 해석, 핵심 설명은 내가 직접 |

## 스킬이 어디 있고 누가 읽나

| 스킬 묶음 | 원본 위치 | Codex | Claude Code | Antigravity (agy) |
|---|---|---|---|---|
| [B] Bapsang 역할 스킬 | 레포 `.agents/skills/` | 직접 읽음 | `.claude/skills/` 사본 | 직접 읽음 (스킬 이름이 슬래시 명령이 됨) |
| [개인] deliver-task, learn-and-build, web-design-guidelines | `~/.codex/skills/` | 원본 사용 | 레포 `.agents/shared-skills/` → `.claude/skills/` 사본 | 필요할 때 스킬이 `.agents/shared-skills/`를 경로로 직접 읽음 |
| [개인] design-director, token-usage-log, architecture-diagrams | `~/.codex/skills/` | 원본 사용 | 없음 | 없음 |
| [외부] impeccable, emil-design-eng | `~/.codex/skills/` | 원본 사용 | 없음 | 없음 |
| [Codex] review-agent, gh-fix-ci, gh-address-comments, yeet | Codex 내장/GitHub 플러그인 | 사용 | 없음 | 없음 |
| [Orca] orchestration, orca-cli | `~/.agents/skills/` | 사용 | 오르카가 설치한 경우 | 오르카가 설치한 경우 |
| Claude 서브에이전트 | 레포 `.agents/claude-subagents/` | — | `.claude/agents/` 사본 | — |

- `.claude/` 사본은 `node scripts/agent/sync-agents.mjs`가 만든다(오르카 worktree 생성 때 자동). git에는 올리지 않는다.
- 개인 스킬을 고쳤으면 `~/.codex/skills/`의 원본을 고친 뒤 `.agents/shared-skills/`에 다시 복사한다.
- 공통 규칙은 `AGENTS.md`, 작업 방식은 `docs/agent/WORKFLOWS.md`와 `REFACTORING_PRINCIPLES.md`, 디자인 기준은 `apps/frontend/DESIGN.md`(+ `gemini.md`).

## Issue 하나의 흐름

```mermaid
flowchart LR
  A[아이디어] -->|Claude tech-lead<br/>issue-spec| B[Issue<br/>수용 기준 + mode + 담당]
  B -->|design| C[Claude designer<br/>design-spec]
  B -->|mode:delivery| D[Codex<br/>deliver-task]
  B -->|mode:portfolio| P[나 + Claude/Codex<br/>learn-and-build]
  C --> D
  D --> E{CI 통과?}
  P --> E
  E -->|아니오| F[Codex gh-fix-ci] --> E
  E -->|예| G[다른 회사 리뷰<br/>code-review]
  G -->|design| H[agy<br/>design-review + web-design-guidelines]
  G -->|risky| I[agy<br/>2차 code-review + impact-analysis]
  G --> J{내 판단}
  H --> J
  I --> J
  J -->|반영할 지적 지정| K[Codex gh-address-comments] --> E
  J -->|머지| L[main]
  L -->|주 1회| M[Claude retro]
```

## 리뷰 성적 확인 ("하면서 확인")
리뷰 코멘트에 👍(맞는 지적 있음) / 👎(헛다리)만 달아두면 `node scripts/agent/review-stats.mjs`가 모델별 적중률을 표로 보여준다. 2~3주 뒤 이 표를 보고 리뷰 담당을 바꾼다. Codex 토큰은 `token-usage-log`가 `docs/logs/token-usage.md`에 Issue별로 남긴다.
