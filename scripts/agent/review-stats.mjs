#!/usr/bin/env node
// 모델별 리뷰 성적 집계. code-review / design-review 스킬이 남긴 PR 코멘트("## 리뷰 결과", "리뷰어: ...")를 모은다.
// 사람은 각 리뷰 코멘트에 👍(맞는 지적이 있었음) / 👎(헛다리) 반응만 달면 된다.
// 사용: node scripts/agent/review-stats.mjs [--limit 50]
import { execFileSync } from "node:child_process";

const limitIdx = process.argv.indexOf("--limit");
const limit = limitIdx > 0 ? process.argv[limitIdx + 1] : "50";
const gh = (args) => JSON.parse(execFileSync("gh", args, { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 }));

const repo = gh(["repo", "view", "--json", "nameWithOwner"]).nameWithOwner;
const prs = gh(["pr", "list", "--state", "all", "--limit", limit, "--json", "number"]);

const stats = new Map();
for (const { number } of prs) {
  const comments = gh(["api", `repos/${repo}/issues/${number}/comments`, "--paginate"]);
  for (const c of comments) {
    if (!c.body?.startsWith("## 리뷰 결과")) continue;
    const reviewer = (c.body.match(/^리뷰어:\s*(.+)$/m)?.[1] ?? "unknown").trim();
    const s = stats.get(reviewer) ?? { reviews: 0, p0: 0, p1: 0, up: 0, down: 0, changes: 0 };
    s.reviews++;
    s.p0 += (c.body.match(/\[P0\]/g) ?? []).length;
    s.p1 += (c.body.match(/\[P1\]/g) ?? []).length;
    if (/REQUEST_CHANGES/.test(c.body.split("\n")[0])) s.changes++;
    s.up += c.reactions?.["+1"] ?? 0;
    s.down += c.reactions?.["-1"] ?? 0;
    stats.set(reviewer, s);
  }
}

if (stats.size === 0) {
  console.log("집계할 리뷰 코멘트가 없습니다.");
  process.exit(0);
}
console.log(`| 리뷰어 | 리뷰 수 | 변경 요청 | P0 | P1 | 👍 | 👎 | 적중률 |`);
console.log(`|---|---|---|---|---|---|---|---|`);
for (const [r, s] of [...stats].sort((a, b) => b[1].reviews - a[1].reviews)) {
  const judged = s.up + s.down;
  const hit = judged ? `${Math.round((s.up / judged) * 100)}%` : "-";
  console.log(`| ${r} | ${s.reviews} | ${s.changes} | ${s.p0} | ${s.p1} | ${s.up} | ${s.down} | ${hit} |`);
}
