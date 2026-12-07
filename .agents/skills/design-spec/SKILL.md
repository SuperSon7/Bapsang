---
name: design-spec
description: Product Designer 역할. `design` 라벨 Issue의 화면 스펙(레이아웃, 상태, 인터랙션, 사용할 토큰)을 구현 전에 작성하거나 DESIGN.md를 갱신할 때 사용.
---

# 화면 스펙 작성 (Product Designer)

구현 전에 "무엇이 어떻게 보이고 움직여야 하는지"를 글로 확정한다. 코드는 쓰지 않는다.

## 절차
1. `apps/frontend/DESIGN.md`를 읽는다. 원칙과 토큰이 이 작업의 제약이다.
2. 현재 화면을 확인한다. `docs/agent/screenshots/`에 최근 캡처가 없으면 `node scripts/agent/capture.mjs`로 찍는다.
3. Issue에 아래 스펙을 코멘트로 단다(`gh issue comment`).
4. DESIGN.md에 없는 새 패턴이 필요하면 DESIGN.md 변경을 같은 스펙에 제안하고 `needs-human` 라벨을 붙인다. 토큰을 임의로 늘리지 않는다.

## 스펙 템플릿
```markdown
### 화면 스펙
- 대상 화면/컴포넌트:
- 사용자 목표:
- 레이아웃: (데스크톱 1440 / 모바일 375 각각, 위에서 아래 순서로)
- 상태: 기본 / 빈 상태 / 로딩 / 에러 / (권한 없음)
- 인터랙션: (클릭, 입력 검증, 포커스 이동, 키보드)
- 사용 토큰: (색, 타이포, 간격 이름만. hex 금지)
- 접근성: (대비, 라벨, 포커스 표시)
- 검수 포인트: (Design Reviewer가 확인할 3~5개)
```

## 원칙
- 기능이 먼저, 장식은 나중
- 새 컴포넌트보다 기존 패턴 재사용
- 텍스트는 실제 서비스 문구로 (lorem ipsum 금지)
