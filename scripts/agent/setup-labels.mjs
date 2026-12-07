#!/usr/bin/env node
// 에이전트 워크플로우용 GitHub 라벨 생성(이미 있으면 색/설명만 갱신). 사람이 한 번 실행한다.
// 사용: node scripts/agent/setup-labels.mjs
import { execFileSync } from "node:child_process";

const labels = [
  ["impl:codex", "1f6feb", "구현 담당: Codex"],
  ["impl:claude", "d97706", "구현 담당: Claude"],
  ["review:claude", "d97706", "코드 리뷰 담당: Claude"],
  ["review:codex", "1f6feb", "코드 리뷰 담당: Codex"],
  ["design", "a855f7", "UI 변경: 화면 스펙 + 디자인 검수 필요"],
  ["needs-spec", "fbbf24", "수용 기준 부족: Tech Lead가 스펙 보강"],
  ["needs-human", "dc2626", "사람 승인 필요 (스키마/인증/메이저 업그레이드/규칙 변경 등)"],
  ["ready", "16a34a", "스펙 완료, 구현 가능"],
  ["mode:delivery", "0ea5e9", "빠르게 구현 (deliver-task)"],
  ["mode:portfolio", "7c3aed", "학습하며 구현, 사람이 설계 판단 (learn-and-build)"],
  ["risky", "ea580c", "2차 리뷰(Gemini /review2) + 영향 분석 대상"],
];

for (const [name, color, desc] of labels) {
  execFileSync("gh", ["label", "create", name, "--color", color, "--description", desc, "--force"], {
    stdio: "inherit",
  });
}
console.log(`labels ready: ${labels.length}`);
