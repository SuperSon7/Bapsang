#!/usr/bin/env node
// Claude Code·Gemini CLI용 파일 생성. 원본은 .agents/ 아래에만 두고 이 스크립트로 복사한다.
//   .agents/skills/*            → .claude/skills/   (Bapsang 역할 스킬. Codex·Gemini는 원본을 직접 읽음)
//   .agents/shared-skills/*     → .claude/skills/, .gemini/skills/
//                                  (개인 스킬 사본: deliver-task, learn-and-build, web-design-guidelines.
//                                   Codex는 ~/.codex/skills의 원본을 쓰므로 Codex가 읽는 경로에는 두지 않는다)
//   .agents/claude-subagents/*  → .claude/agents/   (Claude 서브에이전트: tech-lead, designer, code-reviewer)
// orca.yaml setup에서 worktree마다 자동 실행된다.
import { cpSync, existsSync, rmSync, mkdirSync, readdirSync } from "node:fs";
import { join } from "node:path";

const root = process.cwd();
const targets = {
  ".claude/skills": [".agents/skills", ".agents/shared-skills"],
  ".gemini/skills": [".agents/shared-skills"],
  ".claude/agents": [".agents/claude-subagents"],
};
for (const [to, froms] of Object.entries(targets)) {
  const dst = join(root, to);
  if (existsSync(dst)) rmSync(dst, { recursive: true, force: true });
  mkdirSync(dst, { recursive: true });
  for (const from of froms) {
    const src = join(root, from);
    if (!existsSync(src)) {
      console.error(`${from}가 없습니다. 레포 루트에서 실행하세요.`);
      process.exit(1);
    }
    for (const name of readdirSync(src)) {
      if (name === "README.md") continue;
      cpSync(join(src, name), join(dst, name), { recursive: true });
    }
  }
  console.log(`synced ${froms.join(" + ")} -> ${to} (${readdirSync(dst).length})`);
}
