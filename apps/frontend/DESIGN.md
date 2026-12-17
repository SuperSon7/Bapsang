# DESIGN.md — Bapsang 프론트엔드 디자인 기준

## 페이지별 CSS 로드 순서 (#73)

정적 HTML의 첫 stylesheet가 공통 스타일을, 두 번째가 화면 스타일을 불러온다. 공개 프로필은 첫 파일만 사용한다. 아래 순서는 브라우저가 중첩된 `@import`를 펼쳐 적용하는 순서다. 파일 경로는 `apps/frontend/public` 기준이다.

| 화면 | HTML의 stylesheet 순서 | 적용 순서 |
|---|---|---|
| 피드, 밥상뒤집기 목록 | `/styles/common.css` → `/styles/pages/{index,ruined}.css` | global → header → footer → 화면 → 로그인 안내 |
| 글 상세, 밥상뒤집기 상세, 로그인, 가입, 내 프로필, 비밀번호 | `/styles/common.css` → `/styles/pages/각 화면.css` | global → header → footer → 화면 → toast → 로그인 안내 |
| 글 작성·수정 | `/styles/editor-common.css` → `/styles/pages/{create-post,update-post}.css` | editorState → global → header → footer → 화면 → toast → 로그인 안내 |
| 랜딩 | `/styles/landing-base.css` → `/landing.css` | Google Fonts → global → footer → 랜딩 |
| 공개 프로필 | `/global.css` | global |

- 편집기 상태 규칙은 공통 버튼과 선택자가 겹친다. 작성·수정 페이지만 `editorState.css`를 먼저 읽고 이어서 `common.css`를 사용한다.
- 로그인 안내의 `protectedAction.css`는 이전에 JS가 마지막에 추가하던 위치를 유지한다. 안내·확인 모달과 토스트는 동작할 때 DOM에 나타난다. 피드 미리보기는 `index.css`가 담당한다.
- 랜딩은 기존 Google Fonts 주소와 두 개의 `preconnect`(googleapis, gstatic)를 유지한다. 공개 프로필에는 헤더·푸터를 추가하지 않는다. 기존 화면에서 읽지 않던 sidebar·layout 스타일도 공통 파일에 넣지 않는다.
- `stylesheets.test.js`가 12개 템플릿의 링크 수와 위 순서를 검사한다. 4절의 토큰 교체 계획과 당시 랜딩 구조는 #8 시점의 기록이다.

화면 비교는 같은 Edge에서 기준·수정본 Express 서버를 서로 다른 포트로 띄운 뒤 저장소 루트에서 실행한다. `UI_BASE`는 수정본, `UI_BASELINE`은 기준 서버 주소다. `PLAYWRIGHT_MODULE`로 로컬 Playwright 경로를 지정할 수 있다.

```powershell
$env:UI_BASE = 'http://localhost:3388'
$env:UI_BASELINE = 'http://localhost:3389'
node scripts/agent/verify-styles.cjs
```

`STYLE_CAPTURES`를 지정하면 그 폴더의 `baseline/`과 `candidate/`에 PNG가 남는다. 두 서버는 같은 합성 응답·시간·글꼴 로딩 조건으로 비교한다. 일반 모션 및 1279/1280px 경계는 `verify-landing.cjs`와 `verify-feed.cjs`에서 확인한다.

## #38 접근성 보완 토큰
- `--action-color: #9A3412`: 흰 글자의 실제 행동 버튼. 흰색 대비 7.31:1.
- `--error-text: #B91C1C`: 흰 배경 오류 문구. 흰색 대비 6.47:1.
- 기존 `--primary-color`는 장식·강조에 유지한다. 44px은 터치 제어 최소 치수이며 간격 토큰이 아니다.

> 상태: **토큰 확정** (#8). 화면 CSS의 토큰 교체는 후속 이슈(3-2/3-3/3-4)에서 진행한다.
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

## 3. 토큰 (확정, `public/global.css`의 `:root`)

> #8에서 확정했다. 새 코드와 화면 교체 작업은 이 절의 토큰만 쓴다. 하드코딩 값을 토큰으로 바꾸는 기준은 4절이다.
> 현재 랜딩은 `landing-base.css`에서 `global.css`를 읽는다. 최초 토큰 조사 결과는 4-6에 남겨 두었다.

### 3-1. 색
| 토큰 | 값 | 용도 |
|---|---|---|
| `--primary-color` | `#F97316` | 주요 버튼, 링크 강조, 필수 표시 |
| `--primary-hover` | `#EA580C` | 주요 버튼 hover (`#EA580C`, `#DD6311` 통합) |
| `--secondary-color` | `#FFF7ED` | 강조 배경(옅은 주황) |
| `--text-color` | `#0F172A` | 제목, 라벨, readonly 입력 값 |
| `--body-text-color` | `#475569` | 본문 |
| `--text-muted` | `#64748B` | 보조 텍스트, placeholder, 아이콘 |
| `--text-inverse` | `#FFFFFF` | primary/어두운 배경 위 글자 |
| `--background-light` | `#FFFFFF` | 카드, 입력 배경 |
| `--background-pale` | `#F8FAFC` | 페이지 배경 |
| `--background-muted` | `#F1F5F9` | readonly 입력, 메뉴 hover 같은 옅은 면 |
| `--background-hover` | `#E2E8F0` | 중립 버튼 배경/hover (`--border-color`와 값은 같고 의미가 다르다) |
| `--border-color` | `#E2E8F0` | 테두리, 구분선 |
| `--error-color` | `#EF4444` | 에러 메시지, 위험 행동 |
| `--error-bg` | `#FEF2F2` | 에러/위험 행동의 옅은 배경 |
| `--success-color` | `#22C55E` | 성공 메시지 |
| `--warning-color` | `#F59E0B` | toast warning 상태(노랑). 폐기 예정 `--warning-red`(빨강)와 별개 |

### 3-2. 타이포
| 토큰 | 값 |
|---|---|
| `--font-body` | `'Noto Sans KR', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif` |
| `--font-heading` | `'Gowun Batang', 'Noto Serif KR', serif` |
| `--font-handwriting` | `'Nanum Pen Script', cursive` |

폰트 패밀리 토큰은 지금 쓰는 폰트에 이름만 붙인 것이다(새 폰트 아님).

| 크기 | 값 | | 굵기 | 값 | | 줄 높이 | 값 |
|---|---|---|---|---|---|---|---|
| `--font-size-xs` | 0.8125rem (13) | | `--font-weight-regular` | 400 | | `--line-height-tight` | 1.3 |
| `--font-size-sm` | 0.875rem (14) | | `--font-weight-medium` | 500 | | `--line-height-snug` | 1.4 |
| `--font-size-md` | 1rem (16) | | `--font-weight-semibold` | 600 | | `--line-height-base` | 1.6 |
| `--font-size-lg` | 1.125rem (18) | | `--font-weight-bold` | 700 | | `--line-height-relaxed` | 1.8 |
| `--font-size-xl` | 1.25rem (20) | | | | | | |
| `--font-size-2xl` | 1.5rem (24) | | | | | | |
| `--font-size-3xl` | 2rem (32) | | | | | | |
| `--font-size-4xl` | 2.5rem (40) | | | | | | |

### 3-3. 간격 (4px 단위)
`--space-1` 4px · `--space-2` 8px · `--space-3` 12px · `--space-4` 16px · `--space-5` 20px · `--space-6` 24px · `--space-8` 32px · `--space-10` 40px · `--space-12` 48px · `--space-16` 64px · `--space-20` 80px

본문 컨테이너: 최대 너비 1100px, 좌우 여백 `--space-6`.

### 3-4. 모서리
| 토큰 | 값 | 용도 |
|---|---|---|
| `--radius-sm` | 8px | 입력, 버튼 |
| `--radius-md` | 12px | 카드 |
| `--radius-lg` | 16px | 모달, 글 상세, 확인 창 |
| `--radius-full` | 9999px | 알약(pill, 배지), 아바타, 스피너 |

### 3-5. 브레이크포인트
| 토큰 | 값 |
|---|---|
| `--bp-sm` | 640px |
| `--bp-md` | 768px |
| `--bp-lg` | 1024px |

- CSS custom property는 `@media` 조건 안에서 평가되지 않는다. **`@media`에는 숫자를 직접 쓴다.** `--bp-*`는 문서 기준값이자 JS(`getComputedStyle` → `matchMedia`)용이다.
- 새 코드: 모바일 퍼스트 `min-width: 640px / 768px / 1024px`만 쓴다.
- 기존 `max-width`: 리팩터링 전까지 `max-width: 639px / 767px / 1023px`(bp − 1px) 형태만 허용한다.
- **예외: 메인 그리드 `min-width: 1280px` 4열 규칙(`index.css`)은 유지한다.** 오너 결정(#8 D5 오버라이드). 3열과의 비교는 이후 화면 작업에서 따로 한다. 3-4 교체 때 이 규칙을 지우지 않는다.

## 4. 토큰 마이그레이션 (3-2 / 3-3 / 3-4 참조용)

이슈 배정: **3-2** global, header, footer, toast · **3-3** login, signup, update-password, user, create-post, post, update-post · **3-4** index, landing, ruined, ruined-detail.
교체는 각 후속 이슈에서 한다. #8은 토큰 추가와 이 문서만 바꿨고 화면 CSS는 그대로다.

### 4-1. 색 매핑
| 현재 값 | 횟수 | 파일 | 토큰 | 이슈 |
|---|---|---|---|---|
| `#EA580C` | 9 | index(2), ruined-detail, ruined, update-password, post(2), header, toast | `--primary-hover` | 3-2/3-3/3-4 |
| `#DD6311` | 7 | landing(2), login, signup, create-post, update-post, user | `--primary-hover` | 3-3/3-4 |
| `#F97316` | 9 (+fallback 4) | update-password(6), footer, landing 그라디언트(2) | `--primary-color` | 3-2/3-3 |
| `#94A3B8` 글자 | 3 | header 검색 아이콘, post placeholder, footer | `--text-muted` (글자가 진해짐) | 3-2/3-3 |
| `#94A3B8` 테두리 | 1 | update-password 입력 | `--border-color` | 3-3 |
| `#94A3B8` disabled 배경 | 1 | update-password 버튼 | 배경 `--background-hover` + 글자 `--text-muted` | 3-3 |
| `#6B7280` (`--burnt-gray`) | 2 | ruined | `--text-muted` | 3-4 |
| `#0F172A` | 3 (+fallback 5) | update-password(2), footer 테두리 | `--text-color` | 3-2/3-3 |
| `#111827`, `#333` | 1, 1 | landing 히어로 배경, 폴라로이드 캡션 | `--text-color` | 3-4 |
| `#475569` | 2 (+fallback 2) | update-password, footer | `--body-text-color` | 3-2/3-3 |
| `white`/`#FFFFFF` 글자 | 25 | 전체 버튼 글자 | `--text-inverse` | 전체 |
| `white`/`#FFFFFF` 배경·테두리 | 11 | 카드, footer, update-password | `--background-light` | 전체 |
| `#CCCCCC` | 1 | `landing.css`의 `.footer-links a`. 실제 배경은 흰색이다(`<footer>`에 클래스가 없어 주황 `.footer`는 적용되지 않고 `footer.css`가 적용됨). 지금 대비 1.45:1(`opacity: 0.8` 포함) | 값 대신 **규칙 삭제**: `landing.css`의 `.footer-links`, `.footer-links a`(+`:hover`)를 지우고 공통 `footer.css` 링크색 `--body-text-color`(흰 배경 7.58:1)를 따른다. `--text-inverse`는 쓰지 않는다(1:1). 승인 매핑(`--text-inverse`) 변경이므로 **오너 재확인** | 3-4 |
| `#F8FAFC` | 1 | update-password | `--background-pale` | 3-3 |
| `#E2E8F0` 테두리 | 1 | header 검색창 | `--border-color` | 3-2 |
| `#E2E8F0` 배경 | 1 | post `.cancel-edit-btn:hover` (기본은 이미 `--background-pale`) | `--background-hover` | 3-3 |
| `#E2E8F0` 배경 + `#CBD5E1` | 1 + 1 | update-post 취소 버튼 `.auth-button.secondary` / `:hover` | 한 쌍으로 교체: 기본 `--background-muted`, hover `--background-hover`. 둘을 같은 토큰으로 두지 않는다(hover 피드백 유지). 기본이 `#E2E8F0` → `#F1F5F9`로 옅어진다. 글자 `--text-color` 대비 16.30 / 14.48 | 3-3 |
| `#F1F5F9`, `#f1f1f1` | 1, 1 | user readonly, header 드롭다운 hover | `--background-muted` | 3-2/3-3 |
| `#EF4444` | 3 (+fallback 3) | update-password(2), update-post 삭제 버튼 | `--error-color` | 3-3 |
| `var(--warning-red)` | 6 | ruined(3), ruined-detail(3) | `--error-color` | 3-4 |
| `#FEF2F2` | 2 | post | `--error-bg` | 3-3 |
| `#F59E0B` | 3 | toast | `--warning-color` | 3-2 |
| `#22C55E` | fallback 3 | toast | fallback 삭제 | 3-2 |
| `#FDA05A`, `#FFEDD5` | 2, 2 | landing, ruined 그라디언트 | 예외: 페이지 로컬 custom property로 선언하면 허용 | 3-4 |
| JS `style.color = 'green'` / `'red'` | 5 / 8 | signup.js, user.js | `.is-valid`/`.is-invalid` 클래스 + `--success-color`/`--error-color` (지금 `#008000`/`#FF0000`이라 색이 바뀐다) | 3-3 |
| `rgba(...)` 그림자·포커스 링·오버레이 | 47 | 전체 | 범위 밖. 그림자/포커스 토큰은 후속 이슈. 그때까지 P1 예외 | 별도 |

`header.css`, `toast.css`의 `var(--x, #hex)` fallback은 하드코딩으로 보지 않는다. 3-2에서 fallback만 지운다. `header.css`의 `--card-background-color`(정의 없음)는 `--background-light`로 바꾼다.

**공통 footer 예외 (3-2 → 3-4 순서):** `landing.html`은 `global.css` 없이 `footer.css`를 불러온다(랜딩이 불러오는 공통 CSS는 이것 하나). 랜딩에서 쓸 수 있는 토큰은 `landing.css` `:root`의 `--primary-color`, `--text-color`, `--body-text-color`, `--background-light`, `--background-pale`, `--font-*`뿐이다. 그래서 3-2에서 `footer.css`를 바꿀 때 **이 밖의 토큰(색·간격·글자 크기·줄 높이)은 모두 fallback을 붙인다.** fallback 값은 토큰 값과 같게 쓴다. fallback이 없으면 랜딩에서 그 선언이 무효가 된다. 상속 속성은 부모 값을 받는다. 글자색은 `body`의 `#475569`, 글자 크기는 16px, 줄 높이는 `normal`이 된다(랜딩 `body`에 line-height가 없음). padding/margin은 0이 된다.

| `footer.css` 현재 | 3-2 교체 (fallback 포함) |
|---|---|
| `footer` `padding: 30px 20px` | `padding: var(--space-8, 32px) var(--space-5, 20px)` |
| `footer` `color: #94A3B8` | `color: var(--text-muted, #64748B)` |
| `footer` `font-size: 14px` | `font-size: var(--font-size-sm, 0.875rem)` |
| `.footer-links` `margin-bottom: 15px` | `margin-bottom: var(--space-4, 16px)` |
| `.footer-links a` `margin: 0 10px` | `margin: 0 var(--space-3, 12px)` |
| `.footer-info p` `margin: 5px 0` | `margin: var(--space-1, 4px) 0` |
| `.footer-info p` `line-height: 1.6` | `line-height: var(--line-height-base, 1.6)` |

바뀌는 값(30→32px 등)은 4-3 반올림 규칙에 따른 3-2의 의도된 변화다. 랜딩에 이미 있는 토큰(배경 `#FFFFFF`, 테두리 `#0F172A`, 링크 `#475569`, hover `#F97316`)은 fallback 없이 써도 된다. fallback은 3-4에서 랜딩이 `global.css`를 불러온 뒤(4-6) 지운다.

### 4-2. 글자 크기 매핑 (31종 → 8단계)
| 토큰 | 흡수하는 값 (횟수) |
|---|---|
| `xs` | 0.8rem(1), 0.8125rem(3) |
| `sm` | 0.875rem(18), 14px(3), 0.9rem(3) |
| `md` | 1rem(13), 16px(5), 0.9375rem(16) |
| `lg` | 1.0625rem(1), 1.1rem(9), 1.125rem(11), 18px(2), 1.2rem(2) |
| `xl` | 1.25rem(3), 20px(1), 1.375rem(1), 22px(2) |
| `2xl` | 1.5rem(7), 24px(2) |
| `3xl` | 1.75rem(2), 1.8rem(1), 2rem(10) |
| `4xl` | 2.2rem(2), 2.5rem(5), 2.8rem(1) |
| 예외 | 3rem(3), 3.5rem(1), 4rem(1), 6rem(1), 120px(1): 장식/이모지/히어로. 숫자 유지 + `/* display-exception */` 주석 |

- 15px(0.9375rem, 주로 `post.css`): 본문은 `md`, 메타·버튼은 `sm`.
- 굵기: 300→`regular`, 500→`medium`, 600→`semibold`, 700/`bold`→`bold`, 900(ruined 2곳)→`bold`. 300/900은 웹폰트로 로드되지 않는 굵기다.
- 줄 높이: 1.2·1.3→`tight`, 1.4·1.5→`snug`, 1.6→`base`, 1.7·1.8→`relaxed`. 아이콘 정렬용 `1`은 숫자 유지.

### 4-3. 간격 매핑
가장 가까운 단계로, 정확히 중간이면 **올린다**(44px 터치 영역 유지).

| 현재 값 (횟수) | 토큰 |
|---|---|
| 4px(10), 5px(1) | `--space-1` |
| 6px(11), 8px(27) | `--space-2` |
| 10px(15), 12px(45) | `--space-3` |
| 14px(10), 15px(2), 16px(49) | `--space-4` |
| 20px(34) | `--space-5` |
| 24px(45) | `--space-6` |
| 28px(2), 30px(4), 32px(16) | `--space-8` |
| 40px(25) | `--space-10` |
| 50px(2) | `--space-12` |
| 60px(7) | `--space-16` |
| 80px(1) | `--space-20` |
| 예외: 2px(광학 보정), 36px(header 검색 아이콘 자리), 100/120px(랜딩 섹션), %, 음수 | 숫자 유지 |

### 4-4. 모서리 매핑
| 현재 값 (횟수) | 토큰 | 비고 |
|---|---|---|
| 4px(4), 6px(8), 8px(27) | `--radius-sm` | update-password의 4px 입력창이 다른 입력창과 통일된다 |
| 12px(13) | `--radius-md` | 카드 |
| 16px(4), 20px(2: ruined-detail 섹션) | `--radius-lg` | 모달, 글 상세, 확인 창 |
| 20px(2: card-overlay/badge), 24px(3: pill, badge, like-button) | `--radius-full` | 알약 |
| 50%(13) | `--radius-full` | 아바타/스피너, 결과 동일 |

### 4-5. 브레이크포인트 수렴 (640 / 768 / 1024)
| 현재 (횟수, 파일) | 수렴 | 교체 시 레이아웃 변화 |
|---|---|---|
| `max-width: 639px` (4: index, ruined, toast×2) | 640 | 없음 |
| `min-width: 640px` (2: index, ruined) | 640 | 없음 |
| `min-width: 768px` (3: index×2, ruined-detail) | 768 | 없음 |
| `max-width: 767px` (2: ruined-detail, header) | 768 | 없음 |
| `max-width: 768px` (2: landing, post) | `max-width: 767px` | 폭이 정확히 768px일 때만 (iPad 세로가 데스크톱 레이아웃으로) |
| `min-width: 1024px` (2: index, ruined) | 1024 | 없음 |
| `min-width: 1280px` (1: index 그리드 4열) | **유지 (예외)** | 없음. 3-5 예외 참조 |
| `max-width: 992px` (1: landing) | `max-width: 1023px` | 993~1023px에서 1열 전환이 더 일찍 |
| `max-width: 480px` (1: post) | `max-width: 639px` | 481~639px에서 좋아요 영역 줄바꿈이 더 일찍 |
| JS `landing.script.js` `innerWidth <= 768` | `matchMedia('(max-width: 767px)')` | 768px일 때만 |

### 4-6. 폐기 예정 토큰과 알려진 문제
| 토큰/문제 | 현재 | 처리 (3-4) |
|---|---|---|
| `--warning-red` (deprecated) | `ruined.css`에 정의, `--error-color`와 같은 값. `ruined-detail.html`은 `ruined.css`를 불러오지 않아 `ruined-detail.css`의 3곳은 **지금 정의되지 않은 값**이다 | 6곳을 `var(--error-color)`로 바꾸고 정의를 지운다. ruined-detail 배지가 빨갛게 바뀌므로 캡처로 확인. global 별칭은 만들지 않는다 |
| `--burnt-gray` (deprecated) | `ruined.css`, `#6B7280` | `--text-muted` |
| `--chaos-shadow` | `ruined.css` | 그림자 토큰이 생길 때까지 페이지 로컬 유지 |
| 랜딩 `:root` | `landing.html`이 `global.css`를 안 불러오고 `landing.css`가 자체 토큰을 정의 (`--font-body`가 global보다 짧은 fallback) | `global.css`를 `landing.css`보다 먼저 로드하고 중복 `:root`를 지운다. 리셋/body 스타일이 들어오므로 캡처 확인. 그 뒤 `footer.css`의 fallback(색·간격·글자 크기·줄 높이 전부, 4-1 공통 footer 예외 표)을 삭제한다. 쓰이지 않는 `.footer` 그라디언트 규칙도 함께 정리 |
| `layout.css`, `sidebar.css` | 어디서도 불러오지 않음 | 3-2에서 삭제 여부 결정 |

### 4-7. 대비 부채 (WCAG AA, 값은 #8에서 유지)
| 조합 | 대비 | 판정 |
|---|---|---|
| `--text-muted` / 흰색 | 4.76 | 통과 |
| `--text-muted` / `--background-pale` | 4.55 | 통과 |
| `--text-muted` / `--background-muted` | 4.34 | 큰 글자만. readonly 값은 `--text-color` |
| `--body-text-color` / 흰색 | 7.58 | 통과 |
| 흰 글자 / `--primary-color` (모든 primary 버튼) | 2.80 | **미달** |
| 흰 글자 / `--primary-hover` | 3.56 | 큰 글자만 |
| `--error-color` 글자 / 흰색 | 3.76 | **미달** |
| `--success-color` / 흰색 | 2.28 | **미달** |
| `--warning-color` / 흰색 | 2.15 | **미달** |

후속: `needs-human` + `design` 별도 이슈에서 브랜드 색을 정한다. 참고 후보: 버튼 글자 `#0F172A`(6.37) 또는 primary `#C2410C`(5.18), 에러 `#DC2626`(4.83), 성공 `#15803D`(5.02), 경고 글자 `#B45309`(5.02).

## 5. 화면 목록 (캡처 대상: `docs/agent/pages.json`)
| 화면 | 경로 | 로그인 |
|---|---|---|
| 랜딩 | `/landing` | |
| 메인(목록) | `/` | |
| 망한 요리 목록 / 상세 | `/ruined`, `/ruined-detail` | |
| 로그인 / 회원가입 | `/login`, `/signup` | |
| 글 상세 | `/post/:id` | |
| 글 작성 / 수정 | `/post`, `/post/:id/edit` | 필요 |
| 내 정보 / 비밀번호 변경 | `/user/me`, `/password` | 필요 |

## 6. 상태 규칙
모든 데이터 화면은 네 가지 상태를 가진다: 기본 / 빈 상태(안내 문구 + 다음 행동) / 로딩(`shared/utils/loadingUtil.js`) / 에러(`shared/component/toast`).

## 변경 이력
- #8: 옛 4절(현재 문제)과 5절(제안 토큰)을 3절(확정 토큰)과 4절(마이그레이션)로 재편. 제안 대비 바뀐 점: `--text-muted` `#94A3B8` → `#64748B`(AA), 글자 크기 7 → 8단계(`xl` 20px 추가, 이후 이름 한 칸씩 이동), `--space-12/16/20`, 색 상태 토큰 5개, `--bp-*` 추가. 1280px 4열은 오너 결정으로 유지.
