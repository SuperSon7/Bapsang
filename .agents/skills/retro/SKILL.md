---
name: retro
description: 스프린트(머지된 PR 묶음)를 돌아보고 반복된 리뷰 지적을 AGENTS.md/DESIGN.md 규칙으로 승격하거나 ADR을 남길 때 사용. "회고", "이번 주 정리", "규칙 업데이트" 요청에 사용.
---

# 회고 (Retro)

## 절차
1. 기간 내 머지/닫힌 PR과 리뷰 코멘트를 모은다: `gh pr list --state all --search "updated:>=<날짜>" --json number,title,state,labels`, 각 PR의 `gh pr view <번호> --comments`.
2. `node scripts/agent/review-stats.mjs`로 모델별 리뷰 성적(지적 수, 사람의 👍/👎)을 본다.
3. 다음을 찾는다:
   - 2번 이상 반복된 리뷰 지적 → AGENTS.md "작업 규칙" 또는 "Code Review Rules"에 한 줄로 승격
   - 반복된 디자인 지적 → DESIGN.md 원칙/토큰에 반영
   - 되돌리기 어려운 결정 → `docs/adr/NNNN-<제목>.md` (배경, 결정, 대안, 결과)
   - 👎가 많은 리뷰어/스킬 → 해당 SKILL.md의 "볼 것"이나 출력 규칙 수정 제안
4. 규칙 파일 변경은 브랜치 `chore/retro-<날짜>`의 PR로 올린다(`needs-human`). 규칙은 짧게 유지한다: 추가할 때 오래된 규칙 하나를 지울 수 있는지 먼저 본다.

## 출력: `docs/agent/retro/<날짜>.md`
- 이번 기간 처리한 Issue/PR 수, 반려율
- 잘 된 것 / 반복된 문제
- 규칙 변경 제안 (diff 형태)
- 모델별 리뷰 성적 요약과 역할 배분 조정 제안
