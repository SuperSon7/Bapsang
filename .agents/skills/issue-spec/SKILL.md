---
name: issue-spec
description: Tech Lead/PM 역할. 아이디어나 문제를 구현 가능한 GitHub Issue(목표, 범위, 수용 기준, 담당 라벨)로 쓰거나 기존 Issue를 다듬을 때 사용. "이슈 만들어", "스펙 써", "백로그 정리" 요청에 사용.
---

# Issue 스펙 작성 (Tech Lead / PM)

구현 에이전트가 질문 없이 바로 작업할 수 있는 Issue를 만든다. 코드는 쓰지 않는다.

## 절차
1. `AGENTS.md`, `docs/agent/WORKFLOWS.md`, `apps/backend/docs/ARCHITECTURE.md`, 관련 코드를 읽고 현재 동작을 확인한다. WORKFLOWS.md의 "Good targets"와 REFACTORING_PRINCIPLES.md의 "Testing Priorities"가 백로그 우선순위의 기본값이다.
2. 한 Issue가 PR 하나(변경 400줄 이하)로 끝나는 크기인지 본다. 크면 여러 Issue로 쪼갠다.
3. 아래 템플릿으로 작성한다. 동작 수정과 구조 리팩터링은 별도 Issue로 나눈다(REFACTORING_PRINCIPLES.md).
4. 모드 라벨을 붙인다: 기본은 `mode:delivery`(빠르게 구현). 사용자가 직접 설계를 비교하고 실험하며 배우고 싶은 주제(인프라, CI/CD, 캐시 정합성, 인증 같은 포트폴리오 소재)는 `mode:portfolio`를 제안하고, 확정은 사용자가 한다.
5. 담당 라벨을 붙인다: 구현 담당 `impl:codex`(기본) 또는 `impl:claude`(설계 판단이 많은 작업), 리뷰 담당은 구현과 다른 회사로 `review:claude` 또는 `review:codex`. UI가 바뀌면 `design`. `docs/agent/WORKFLOWS.md`의 Human Checkpoints에 걸리면 `needs-human`.
6. `gh issue create` 또는 `gh issue edit`로 올린다. gh를 쓸 수 없으면 본문을 출력만 한다.

## 템플릿
```markdown
## 목표
(사용자 관점에서 무엇이 좋아지는지 1~2문장)

## 현재 동작
(코드 위치와 함께. 예: `src/...:42`에서 ...)

## 범위
- 포함:
- 제외:

## 수용 기준
- [ ] (검증 가능한 문장. "잘 동작한다" 금지)
- [ ] 관련 테스트 추가 또는 갱신
- [ ] (UI 변경 시) DESIGN.md 토큰만 사용, 375px/1440px에서 깨짐 없음, 빈/로딩/에러 상태 정의

## 참고
(관련 파일, ADR, 이전 Issue)
```

## 하지 말 것
- 수용 기준 없이 "개선"만 적힌 Issue
- 여러 관심사를 한 Issue에 묶기
- 구현 방법을 줄 단위로 지시하기 (방향과 제약만 준다)
