# DESIGN.md — Bapsang 프론트엔드 디자인 기준

> 상태: **초안**. 현재 CSS를 분석해 정리한 것이다. 첫 디자인 작업에서 Product Designer(Claude)가 다듬고 사람이 확정한다.
> 코딩 규칙(시맨틱 HTML, Vanilla JS, 모바일 퍼스트)은 `apps/frontend/gemini.md`를 따른다. 이 문서는 **보이는 것**의 기준이다.

## 1. 서비스 성격
- 사랑하는 사람의 요리법과 추억을 기록하는 아카이빙 커뮤니티.
- 톤: 따뜻함, 손글씨 같은 정감, 과하지 않은 장식. 레시피와 사진, 이야기가 주인공이다.

## 2. 원칙
1. 콘텐츠가 먼저: 사진과 글이 가장 크게, UI 장식은 뒤로.
2. 한 화면에 주요 행동은 하나: primary 색 버튼은 화면당 1개가 기본.
3. 일관성이 새로움보다 낫다: 새 컴포넌트를 만들기 전에 기존 패턴을 쓴다.
4. 모바일에서도 같은 일을 할 수 있어야 한다: 375px에서 가로 스크롤, 잘림, 44px 미만 터치 영역 금지.
5. 접근성은 기본값: 텍스트 대비 WCAG AA, 모든 이미지 `alt`, 입력마다 `label`, 포커스 표시 유지.

## 3. 토큰 (현재 `public/global.css`의 `:root`)

### 색
| 토큰 | 값 | 용도 |
|---|---|---|
| `--primary-color` | `#F97316` | 주요 버튼, 링크 강조, 필수 표시 |
| `--secondary-color` | `#FFF7ED` | 강조 배경(옅은 주황) |
| `--text-color` | `#0F172A` | 제목, 라벨 |
| `--body-text-color` | `#475569` | 본문 |
| `--background-light` | `#FFFFFF` | 카드, 입력 배경 |
| `--background-pale` | `#F8FAFC` | 페이지 배경 |
| `--border-color` | `#E2E8F0` | 테두리, 구분선 |
| `--error-color` | `#EF4444` | 에러 메시지, 위험 행동 |
| `--success-color` | `#22C55E` | 성공 메시지 |

### 타이포
- 본문: `'Noto Sans KR'`, 줄 높이 1.6
- 제목(랜딩): `--font-heading` = `'Gowun Batang', 'Noto Serif KR'` (현재 `landing.css`에만 정의)
- 손글씨 강조: `Nanum Pen Script` (랜딩에서 로드)

### 모양
- 모서리: 입력·버튼 8px, 카드 12px, 아바타 50%
- 본문 컨테이너: 최대 너비 1100px, 좌우 여백 24px

## 4. 현재 문제 (분석 결과, 정리 대상)
- 토큰 대신 하드코딩된 색이 많다: hover용 `#EA580C`(9회), `#DD6311`(7회), 회색 `#94A3B8`(5회), `#333`, `#000000` 등.
- 같은 의미의 토큰이 파일마다 따로 있다: `--warning-red`(`ruined.css`)와 `--error-color`가 같은 값.
- `--font-heading`이 랜딩에만 있어서 다른 화면 제목과 서체가 다르다.
- 글자 크기 값이 15종 이상(`0.875rem`, `0.9375rem`, `1.1rem`, `16px`, `14px` 등 rem과 px 혼용).
- 브레이크포인트가 9종(`480/639/640/767/768/992/1024/1280px`)으로 흩어져 있다.

## 5. 목표 토큰 (제안, 확정 전)
정리할 때 아래로 수렴시킨다. 확정되면 `global.css`의 `:root`에 추가하고 이 절을 3절로 옮긴다.

```css
:root {
  /* 색: 상태 변형 */
  --primary-hover: #EA580C;
  --text-muted: #94A3B8;

  /* 타이포 스케일 (rem) */
  --font-size-xs: 0.8125rem;  /* 13 */
  --font-size-sm: 0.875rem;   /* 14 */
  --font-size-md: 1rem;       /* 16 */
  --font-size-lg: 1.125rem;   /* 18 */
  --font-size-xl: 1.5rem;     /* 24 */
  --font-size-2xl: 2rem;      /* 32 */
  --font-size-3xl: 2.5rem;    /* 40 */
  --font-heading: 'Gowun Batang', 'Noto Serif KR', serif;

  /* 간격 (4px 단위) */
  --space-1: 4px; --space-2: 8px; --space-3: 12px; --space-4: 16px;
  --space-5: 20px; --space-6: 24px; --space-8: 32px; --space-10: 40px;

  /* 모서리 */
  --radius-sm: 8px; --radius-md: 12px; --radius-lg: 16px; --radius-full: 9999px;
}
/* 브레이크포인트 (모바일 퍼스트, min-width만 사용): 640px, 768px, 1024px */
```

## 6. 화면 목록 (캡처 대상: `docs/agent/pages.json`)
| 화면 | 경로 | 로그인 |
|---|---|---|
| 랜딩 | `/landing` | |
| 메인(목록) | `/` | |
| 망한 요리 목록 / 상세 | `/ruined`, `/ruined-detail` | |
| 로그인 / 회원가입 | `/login`, `/signup` | |
| 글 상세 | `/post/:id` | |
| 글 작성 / 수정 | `/post`, `/post/:id/edit` | 필요 |
| 내 정보 / 비밀번호 변경 | `/user/me`, `/password` | 필요 |

## 7. 상태 규칙
모든 데이터 화면은 네 가지 상태를 가진다: 기본 / 빈 상태(안내 문구 + 다음 행동) / 로딩(`shared/utils/loadingUtil.js`) / 에러(`shared/component/toast`).
