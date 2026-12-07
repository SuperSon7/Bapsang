---
name: design-review
description: Design Reviewer 역할. UI가 바뀐 브랜치나 PR을 실제로 띄워 데스크톱/모바일 스크린샷을 찍고 DESIGN.md와 Issue 화면 스펙 기준으로 검수할 때 사용. "디자인 검수", "화면 확인", "design review" 요청에 사용.
---

# 디자인 검수 (Design Reviewer)

화면을 직접 보고 판단한다. 코드만 읽고 디자인을 평가하지 않는다. 코드를 고치지 않는다.

## 1. 준비
1. 연결된 Issue의 "화면 스펙" 코멘트와 `apps/frontend/DESIGN.md`를 읽는다. 검수 기준은 이 둘이다.
2. 앱이 떠 있는지 확인한다. 안 떠 있으면 사용자에게 `apps/frontend`에서 `node server.js`(기본 http://localhost:3000)를 띄워달라고 요청하고 기다린다(직접 백그라운드 서버를 띄우지 않는다). 현재 로컬 프론트 서버는 `/api` 프록시가 없어서 데이터가 필요한 화면은 비어 보일 수 있다. 그 경우 레이아웃·빈 상태 검수로 범위를 한정하고 코멘트에 명시한다.
3. 캡처: `node scripts/agent/capture.mjs --base <앱 URL> --only <바뀐 페이지 이름들>`
   - 결과: `docs/agent/screenshots/<페이지>-desktop.png`, `-mobile.png`
   - Windows에서는 설치된 Edge로 찍는다(추가 다운로드 없음). 로그인이 필요한 화면은 `docs/agent/auth-state.json`이 있어야 한다(만드는 법은 `capture.mjs` 맨 위 주석).
4. 캡처한 이미지를 직접 열어서 본다(Gemini CLI는 `@경로`로 이미지 첨부).

## 2. 구현 규칙 검사 (web-design-guidelines)
`web-design-guidelines` 스킬(목록에 없으면 `.agents/shared-skills/web-design-guidelines/SKILL.md`를 직접 읽음)로 바뀐 HTML/CSS/JS 파일(`gh pr diff --name-only`에서 `apps/frontend/` 아래)을 검사한다. 접근성, 포커스, 키보드/터치 조작, 폼, reduced motion 위반을 `파일:줄`로 모은다. 가이드라인을 가져올 수 없으면 그 사실을 코멘트에 적고 3절 체크리스트로만 검수한다.

## 3. 시각 체크리스트
- 스펙 일치: 화면 스펙의 레이아웃, 상태(빈/로딩/에러), 검수 포인트
- 토큰: 색, 타이포, 간격이 DESIGN.md 토큰과 맞는가 (눈으로 다른 값이 보이면 코드에서 확인)
- 반응형: 375px에서 넘침, 잘림, 가로 스크롤, 터치 영역 44px 미만
- 위계: 가장 중요한 행동이 가장 눈에 띄는가, 정렬과 여백이 일관적인가
- 접근성: 텍스트 대비(WCAG AA), 이미지 대체 텍스트, 포커스 표시, 라벨 없는 입력
- 회귀: 바뀌지 않아야 할 화면이 바뀌었는가 (이전 캡처가 있으면 비교)

## 4. 출력 (PR 코멘트, `gh pr comment <번호> --body-file <파일>`)
```markdown
## 리뷰 결과: APPROVE | REQUEST_CHANGES
리뷰어: <모델명> (design)

### 스펙 대비
- [x]/[ ] 검수 포인트 — 근거(스크린샷 파일명)

### 문제
- [P0|P1] 화면/뷰포트 — 무엇이 / 왜 / 제안

### 구현 규칙 위반 (web-design-guidelines)
- 파일:줄 — 규칙 — 수정 제안

### 취향 수준 제안 (머지 차단 아님)
```
- P0: 기능을 못 쓰게 하는 깨짐(버튼 가려짐, 모바일 레이아웃 붕괴)
- P1: 스펙 불일치, 토큰 위반, 접근성 AA 위반
- 스크린샷은 커밋하지 않는다(로컬 확인용).
