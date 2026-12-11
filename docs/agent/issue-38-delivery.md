# #38 UI 구현 인계 — 2026-12-11

승인된 A안 카드 그리드와 B안 상세 발췌·모바일 반응 바를 구현했다. 월별 프로필은 실제 작성자별 조회 및 시간대 계약이 없어 보류했다. 모든 PR은 Draft이며 병합·배포하지 않았다.

## 검토 단위

| 이슈 | Draft PR | 변경과 기반 |
| --- | --- | --- |
| #39 | [#40](https://github.com/SuperSon7/Bapsang/pull/40) | #23 기반 공통 헤더, 375px 글쓰기, 키보드 프로필 메뉴 |
| #41 | [#42](https://github.com/SuperSon7/Bapsang/pull/42) | #40 위 실제 데이터 피드, 빈 상태·오류 재시도, 접근 가능한 미리보기 |
| #43 | [#45](https://github.com/SuperSon7/Bapsang/pull/45) | #42 위 실제 본문 발췌, 모바일 반응 바, 404와 댓글 상태 분리 |
| #46 | [#47](https://github.com/SuperSon7/Bapsang/pull/47) | #27 `issue-27-pkce` 위 보호 행동 안내, 댓글 초안·복귀, Keycloak 계정 관리 |
| #48 | [#49](https://github.com/SuperSon7/Bapsang/pull/49) | #45 위 피드/댓글 커서 재시도·중복 방지, 삭제 댓글과 중첩 replies |
| #50 | [#51](https://github.com/SuperSon7/Bapsang/pull/51) | #49 위 작성·수정 필드 오류와 업로드/저장 실패 시 입력 보존 |
| #52 | [#53](https://github.com/SuperSon7/Bapsang/pull/53) | #51 위 타인 프로필 경로 분리, ruined 가상 데이터 및 스플래시 제거 |
| #54 | [#55](https://github.com/SuperSon7/Bapsang/pull/55) | #53 위 랜딩 대비·모바일 탐색·축소 모션 콘텐츠 |

각 PR의 코드·검증 변경은 400줄 미만이다. #15에는 댓글 생산 코드 결함을 #48로 분리하고 일반 Jest 5분기 범위를 유지한다고 연결했다. #10의 페이지 전체 CSS 토큰화는 별도 범위다.

## 통합 검증

- 로컬 브랜치 `SuperSon7/issue-38-integration`, 작업 트리 `C:/Users/PC/orca/workspaces/Bapsang/issue-38-validation`.
- #47 기반 위 #23 토큰 및 위 UI 커밋을 cherry-pick했다. 충돌 없이 적용되었다. 이 브랜치는 검증용이며 PR 병합 또는 main 변경이 아니다.
- `apps/frontend`에서 `npm test -- --runInBand`: 6 suites, 59/59 통과. #27의 세션·인터셉터·프록시 검사를 포함한다.
- 실제 Express 3391과 Edge headless에서 아래 스크립트를 실행했다. `PLAYWRIGHT_MODULE`은 설치된 Playwright 경로, `UI_BASE`는 격리 서버 주소로 지정한다.

| 스크립트 (`scripts/agent/`) | 실제 검사 |
| --- | --- |
| `verify-header.cjs` | 회원/비회원/인증 × 네 너비, 12장; 경계·터치 높이·Enter/Tab/Escape·포커스 복귀 |
| `verify-feed.cjs` | 데이터/미리보기/빈 상태/오류/로딩 × 네 너비, 20장; 1/3/4/4열, 가상 필드 없음, 명시적 재시도 |
| `verify-detail.cjs` | 상세/댓글 포커스/404 × 네 너비, 12장; 본문 발췌, 반응 바 위치, 입력 가림 방지 |
| `verify-protected-action.cjs` | 네 너비 시트/대화상자, 4장; 비회원 쓰기 0회, 쿼리 복귀, 초안 1회 복구, 자동 좋아요 전송 없음 |
| `verify-paging.cjs` | 원문 마이크로초 커서, 실패 후 목록 유지, 중복 ID 방지, null author·depth 2 replies |
| `verify-editor.cjs` | 작성/수정 오류·실패 × 네 너비, 16장; 공백 오류, 저장 중 비활성, 저장/사진 업로드 실패 시 입력 보존, 사진 선택 취소 |
| `verify-public-surfaces.cjs` | 타인 프로필/ruined × 네 너비, 8장; users/me 호출 0회, 수정 폼 없음, 가상 카드·차단 스플래시 없음 |
| `verify-landing.cjs` | 네 너비, 4장; 44px 제어 영역, 축소 모션 내용 표시, CTA /main 이동 |

캡처 76장은 통합 작업 트리의 `docs/agent/screenshots/issue-{39,41,43,46,50,52,54}/`에 있다. 원래 작업 트리에도 슬라이스별 캡처가 있다. API 데이터와 회원은 브라우저 테스트 fixture이며 제품 코드에는 넣지 않았다. 수동 페이징 검사는 옵저버 자동 요청을 격리하고, 자동 경로는 피드 검사에서 다룬다.

오프라인 `app-page-mockups/drafts/app-page-mockups/direction-a.html` 및 `direction-b.html`의 소스와 375/1440 렌더를 비교했다. A안 열 배치·헤더 역할, B안 큰 발췌·반응 바를 유지했다. 실제 목록 API에 사진/카테고리/발췌가 없어 시안의 풍부한 사진 카드는 재현하지 않는다.

## 디자인 검수와 한계

| Before | After | 이유 |
| --- | --- | --- |
| 헤더 글쓰기 줄바꿈, 이미지 클릭 메뉴 | 한 줄 보조 버튼과 네이티브 메뉴 버튼 | 모바일 가독성과 키보드 접근 |
| 비회원 행동의 즉시 요청 | 즉시 열리는 dialog/모바일 시트 | 이유 안내와 취소, 작업 복귀 |
| 미리보기 진입 애니메이션 | 즉시 진입하는 네이티브 dialog | 반복 키보드 탐색에 지연 없음 |
| 모바일 reveal 조기 반환 | 내용을 보이는 상태로 전환 | 작은 화면·축소 모션에서도 내용 접근 |

Vercel interface guidelines를 읽고 변경 제어의 의미·포커스·라벨·44px 높이·축소 모션을 확인했다. 측정 대비: action `#9A3412`/흰색 7.31:1, error `#B91C1C`/흰색 6.47:1, 랜딩 흰 제목/`#0F172A` 17.85:1, 본문/따뜻한 배경 7.14:1.

Impeccable 정적 검사는 경고 8개를 냈다(기존 숨긴 카테고리 대비 1, 데이터 주입 템플릿의 빈 이미지 4, 간격 2, 기존 테두리 패턴 1). 전체 디자인 무결성 통과로 간주하지 않았다. 동적 이미지 없음 상태는 실제 화면에서 숨김을 확인했다. 기존 페이지 전체 하드코딩 CSS는 #10 후속이다.

실제 Keycloak 계정 왕복, S3/Lambda 업로드 성공, 모바일 OS 소프트 키보드는 재검증하지 않았다. 서버 응답 fixture와 데스크톱 브라우저 포커스 검증을 실제 backend 또는 실기기 검증으로 간주하면 안 된다.

## 남은 결정 및 작업

1. [#44](https://github.com/SuperSon7/Bapsang/issues/44): 카테고리 저장/필터, 목록 사진·발췌, 작성자 ID, 내 글/공개 글 커서 API, 월 기준 시간대, 공개 필드 범위. 전역 피드를 내려받아 닉네임으로 내 글을 추론하지 않았다. 월별 기록·필터 결과 없음·실제 타인 프로필은 미완료다.
2. [#38 영향 분석](https://github.com/SuperSon7/Bapsang/issues/38#issuecomment-7606542866)의 backend 비회원 GET 401, 차단 글 조회 조건, 부분 커서 검증은 변경하지 않았다. 비회원 실서버 여정을 막는다.
3. 이미지 없는 글 수정은 `PostService.updatePost`의 null 이미지 서명 호출 문제가 남는다. null 키는 기존 이미지 삭제로 처리되지 않아 UI는 사진 교체만 제공한다. 외부 이미지 서비스 계약·오류 수정이 필요하다.
4. ruined의 실제 분류 API가 없다. 빈 안내만 제공하며 가상 사연은 제거했다. 실제 카드 플립·키보드 동작은 데이터 연결 후 검수해야 한다.
5. 랜딩의 이용약관/개인정보 문서 라우트가 없다. 실제 문서 작성과 동선 연결이 필요하다.
6. Draft PR은 다른 vendor 리뷰가 필요하다. 에픽 #38은 닫지 않았다.

사용 스킬: implement-issue, deliver-task, design-director(Impeccable → Emil → Vercel), token-usage-log. 자체 구현만 수행했으며 하위 작업자를 만들지 않았다.
