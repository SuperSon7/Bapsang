#!/usr/bin/env node
// 화면 캡처: docs/agent/pages.json의 페이지를 데스크톱/모바일로 찍어 docs/agent/screenshots/에 저장.
// 사용: node scripts/agent/capture.mjs [--base http://localhost:3000] [--only main,login] [--storage docs/agent/auth-state.json]
// 로그인 세션 파일 만들기(한 번): npx -y playwright@1.65.2 open --channel=msedge --save-storage=docs/agent/auth-state.json http://localhost:3000/login
// 브라우저: Windows 기본 Edge(--channel msedge)를 써서 별도 다운로드가 필요 없다.
//           Edge가 없으면 CAPTURE_CHANNEL= (빈 값)으로 실행하고 `npx -y playwright@1.65.2 install chromium` 한 번 실행.
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const PW = "playwright@1.65.2";
const root = process.cwd();
const cfg = JSON.parse(readFileSync(join(root, "docs/agent/pages.json"), "utf8"));

const args = process.argv.slice(2);
const opt = (name) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : undefined;
};
const base = (opt("base") || cfg.baseUrl).replace(/\/$/, "");
const only = opt("only")?.split(",").map((s) => s.trim());
const storageArg = opt("storage");
const channel = process.env.CAPTURE_CHANNEL ?? (process.platform === "win32" ? "msedge" : "");

const outDir = join(root, "docs/agent/screenshots");
mkdirSync(outDir, { recursive: true });

const pages = cfg.pages.filter((p) => !only || only.includes(p.name));
if (pages.length === 0) {
  console.error(`캡처할 페이지가 없습니다. --only 값과 pages.json의 name을 확인하세요.`);
  process.exit(1);
}

const viewports = [
  { tag: "desktop", flags: ["--viewport-size=1440,900"] },
  { tag: "mobile", flags: ["--viewport-size=375,812"] }, // --device는 브라우저를 webkit으로 바꿔서 쓰지 않는다
];

let failed = 0;
for (const page of pages) {
  for (const vp of viewports) {
    const file = join(outDir, `${page.name}-${vp.tag}.png`);
    // 로그인 상태가 필요한 페이지: --storage 또는 pages.json의 storageState 파일이 있으면 그 세션으로 찍는다.
    // 파일이 없으면 로그인 없이 찍는다(로그인 페이지로 리다이렉트된 화면이 찍힐 수 있음).
    const storageFile = storageArg || (page.auth ? cfg.storageState : undefined);
    const useStorage = storageFile && existsSync(join(root, storageFile));
    const cli = [
      "-y", PW, "screenshot", "--browser=chromium", ...vp.flags, "--full-page", "--wait-for-timeout=1500",
      ...(channel ? [`--channel=${channel}`] : []),
      ...(useStorage ? [`--load-storage=${storageFile}`] : []),
      `${base}${page.path}`, file,
    ];
    const r = spawnSync("npx", cli.map((a) => (a.includes(" ") ? `"${a}"` : a)), {
      stdio: "inherit",
      shell: true,
    });
    if (r.status === 0) console.log(`OK  ${file}`);
    else { failed++; console.error(`FAIL ${page.name} (${vp.tag})`); }
  }
}
process.exit(failed ? 1 : 0);
