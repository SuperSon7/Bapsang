# shared-skills

Claude Code와 Gemini CLI가 쓸 수 있게 복사해 둔 스킬 사본이다. Codex는 `~/.codex/skills/`의 원본을 쓰므로 여기를 읽지 않는다.
`node scripts/agent/sync-agents.mjs`가 `.claude/skills/`와 `.gemini/skills/`로 복사한다.

| 스킬 | 출처 |
|---|---|
| deliver-task | 개인 스킬 (`~/.codex/skills/deliver-task`) |
| learn-and-build | 개인 스킬 (`~/.codex/skills/learn-and-build`) |
| web-design-guidelines | vercel-labs/agent-skills (`skills/web-design-guidelines`, commit 1a2c79d, MIT) |

원본을 고친 뒤에는 이 폴더에 다시 복사한다.
