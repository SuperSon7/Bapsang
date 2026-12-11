# 밥상 목업 데이터

[로컬 프리뷰](index.html)를 브라우저에서 열면 됩니다. 파일 탐색기에서는 이 워크트리의 `apps/frontend/mock-preview/index.html`을 두 번 클릭하세요. HTML, 스크립트, 사진을 모두 로컬 파일로 읽으므로 서버나 로그인이 필요하지 않습니다.

2026년 1월부터 12월까지 작성자 12명이 올린 밥상 글 122개를 담았습니다. 최상위 댓글 173개와 답글 202개를 합쳐 총 375개이며, 글 101개에서 답글에 이어진 대화를 볼 수 있습니다. 기존 A·B 예시에 더한 C~L은 화면에서만 쓰는 합성 작성자입니다. 계정이나 인증 정보는 생성하지 않습니다.

| 확인할 장면 | 프리뷰에서 보는 방법 |
| --- | --- |
| 서로의 글에 남긴 댓글과 답글 | 첫 글 `post-022`는 A(떡국집막내)의 떡국입니다. B(누룽지언니)의 질문에 A가 답하고 B가 다시 답합니다. B의 `post-020`에는 A가 댓글을 남겼습니다. |
| 사진과 댓글이 모두 없는 글 | 두 번째 글 `post-021`을 선택하면 사진 없는 글과 댓글 0개가 표시됩니다. |
| 같은 시각에 작성된 두 항목 | 목록과 첫 글의 댓글 모두 20번째 항목(ID 끝자리 003)과 21번째 항목(002)의 작성 시각이 같습니다. ‘글 더 보기’를 끝까지 누르면 일곱 페이지(20개씩 여섯 번과 마지막 2개), 첫 글의 ‘댓글 더 보기’를 누르면 최상위 댓글 22개(20+2)를 읽습니다. |
| 월말과 월초 | 작성자 A의 11월 마지막 글은 `post-001`(11월 30일 23:59:59.999999), 12월 첫 글은 `post-003`(12월 1일 00:00:00)입니다. B의 11월 목록은 비어 있습니다. |
| 지난 계절의 대화 | 작성한 달을 7월로 바꾸면 글 10개가 나옵니다. 작성자 I(달그락남매)를 고르면 ‘복날 둘이 나눈 녹두 닭죽’ 한 편이 남습니다. 녹두와 찹쌀을 넣는 순서를 묻는 댓글부터 조리 뒤의 답글까지 읽을 수 있습니다. |

## 다른 목업에서 쓰기

[dataset.js](dataset.js)를 일반 스크립트로 먼저 로드하면 `BapsangMock`을 쓸 수 있습니다. CommonJS에서는 `require('./mock-preview/dataset')`로 같은 데이터를 읽습니다. [프리뷰 코드](preview.js)가 사용 예입니다.

- `listPosts(cursor?)`, `detail(postId)`, `listComments(postId, cursor?)`는 각각 [게시글 목록 DTO](../../backend/src/main/java/com/vani/week4/backend/post/dto/response/PostSummaryResponse.java), [게시글 상세 DTO](../../backend/src/main/java/com/vani/week4/backend/post/dto/response/PostDetailResponse.java), [댓글 DTO](../../backend/src/main/java/com/vani/week4/backend/comment/dto/CommentResponse.java)의 필드를 반환합니다. 두 목록은 [SliceResponse](../../backend/src/main/java/com/vani/week4/backend/global/dto/SliceResponse.java) 형식이며, 다음 페이지에는 앞 응답의 `nextCursor`를 그대로 전달합니다.
- API 형태의 목록에는 사진이 없습니다. 상세의 `contentDetail.postImageUrl`에는 저장소의 `/assets/landing/…` 경로나 `null`이 들어갑니다. 글 작성자 사진 키는 `authorProfileUrl`, 댓글 작성자 사진 키는 `authorProfileImageUrl`입니다.
- 목업 전용 `fixture`에서는 `authorId`와 댓글 원본의 `postId`로 관계를 찾을 수 있습니다. 기존 `post-001`~`022`와 댓글 25개는 11~12월 시나리오에 쓰입니다. `post-101`~`200`은 1~10월에 매달 10편씩 실은 과거 글입니다. `listPosts(null, { authorId: 'I', month: '2026-07' })`는 프리뷰 전용 필터입니다. 월은 고정된 한국 현지 시각 문자열의 연·월로 분류합니다. 서버의 월별 조회 정책은 [#44](https://github.com/SuperSon7/Bapsang/issues/44)에서 다룹니다.

## 자동 검증

`apps/frontend`에서 `npm ci` 후 `npm test -- --runInBand`를 실행하세요. [데이터 테스트](dataset.test.js)는 기존 예시와 첫 페이지의 해시, 전체 커서 순회, 모든 작성자·월 조합, 댓글의 부모·깊이·집계, 이미지 파일, 새로 로드한 모듈의 응답 일치를 확인합니다.

Playwright와 Chromium이 설치된 환경에서는 같은 폴더에서 `node mock-preview/verify-offline.cjs`로 [브라우저 검증](verify-offline.cjs)을 재실행할 수 있습니다. Playwright를 다른 경로에 설치했다면 `PLAYWRIGHT_MODULE`에 패키지 폴더를, Edge를 쓰려면 `BROWSER_CHANNEL`에 `msedge`를 지정하세요. 375px와 1280px에서 오프라인으로 실제 버튼을 눌러 마지막 페이지와 계절별 대화까지 확인합니다.
