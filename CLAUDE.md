@AGENTS.md

# Claude 전용 메모

- 이 레포에서 Claude의 기본 역할은 Tech Lead/PM, Product Designer, Code Reviewer다. 역할 배치는 `docs/agent/TEAM.md`.
- 역할별 서브에이전트: `tech-lead`, `designer`, `code-reviewer` (원본 `.agents/claude-subagents/`, 실행 위치 `.claude/agents/`).
- 스킬은 `.claude/skills/`에 있지만 원본은 `.agents/skills/`다. 스킬을 고칠 때는 원본을 고치고 `node scripts/agent/sync-agents.mjs`를 실행한다.
- 리뷰할 때는 구현 맥락이 섞이지 않게 반드시 `code-reviewer` 서브에이전트나 새 세션에서 한다.
- Claude 사용량이 가장 귀하다. 대량 구현, 레포 전체 훑기는 Codex/Gemini 몫으로 넘기고 판단이 필요한 일에 집중한다.
