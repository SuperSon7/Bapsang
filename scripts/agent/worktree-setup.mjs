#!/usr/bin/env node
// 오르카가 새 worktree를 만들 때 실행 (orca.yaml → scripts.setup).
// 1) 스킬 동기화  2) 메인 체크아웃의 .env 계열 파일 복사  3) 의존성 설치(감지된 것만)
// 어느 셸(PowerShell, cmd, bash)에서 불려도 같게 동작하도록 Node로 작성.
import { existsSync, copyFileSync, readdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { spawnSync } from "node:child_process";

const here = process.cwd();
const rootPath = process.env.ORCA_ROOT_PATH ? resolve(process.env.ORCA_ROOT_PATH) : null;
const run = (cmd, cwd = here) => {
  console.log(`> ${cmd}${cwd !== here ? `  (in ${cwd})` : ""}`);
  const r = spawnSync(cmd, { cwd, stdio: "inherit", shell: true });
  if (r.status !== 0) console.warn(`  (실패했지만 계속 진행: ${cmd})`);
};

// 1) 스킬 동기화
run("node scripts/agent/sync-agents.mjs");

// 2) .env 계열 복사 (메인 체크아웃 → worktree). 이미 있으면 덮어쓰지 않는다.
if (rootPath && rootPath !== resolve(here)) {
  const envDirs = ["."].concat(ENV_SUBDIRS());
  for (const dir of envDirs) {
    const from = join(rootPath, dir);
    if (!existsSync(from)) continue;
    for (const f of readdirSync(from)) {
      if (!/^\.env(\..+)?$/.test(f) || f.endsWith(".example")) continue;
      const to = join(here, dir, f);
      if (!existsSync(to)) {
        copyFileSync(join(from, f), to);
        console.log(`copied ${join(dir, f)}`);
      }
    }
  }
}

// 3) 의존성 설치 (프로젝트별 위치는 INSTALL_DIRS에서 관리)
for (const dir of INSTALL_DIRS()) {
  const cwd = join(here, dir);
  if (!existsSync(cwd)) continue;
  const has = (f) => existsSync(join(cwd, f));
  if (has("pnpm-lock.yaml")) run("pnpm install --frozen-lockfile", cwd);
  else if (has("yarn.lock")) run("yarn install --frozen-lockfile", cwd);
  else if (has("bun.lockb") || has("bun.lock")) run("bun install", cwd);
  else if (has("package-lock.json")) run("npm ci", cwd);
  else if (has("package.json")) run("npm install", cwd);
}

console.log("worktree setup done");

// ---- 프로젝트 맞춤 설정 ----
function ENV_SUBDIRS() {
  return ["apps/backend", "apps/frontend"];
}
function INSTALL_DIRS() {
  return ["apps/frontend"]; // 백엔드(Gradle)는 첫 ./gradlew test 때 의존성을 받는다
}
