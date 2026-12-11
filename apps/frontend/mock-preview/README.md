# 밥상 목업 데이터

[로컬 프리뷰](index.html)를 브라우저에서 열면 됩니다. 파일 탐색기에서는 이 워크트리의 `apps/frontend/mock-preview/index.html`을 두 번 클릭하세요. HTML, 스크립트, 사진을 모두 로컬 파일로 읽으므로 서버나 로그인이 필요하지 않습니다.

| 확인할 장면 | 프리뷰에서 보는 방법 |
| --- | --- |
| 서로의 글에 남긴 댓글과 답글 | 첫 글 `post-022`는 A(떡국집막내)의 떡국입니다. B(누룽지언니)의 질문에 A가 답하고 B가 다시 답합니다. B의 `post-020`에는 A가 댓글을 남겼습니다. |
| 사진과 댓글이 모두 없는 글 | 두 번째 글 `post-021`을 선택하면 사진 없는 글과 댓글 0개가 표시됩니다. |
| 같은 시각에 작성된 두 항목 | ‘글 더 보기’와 첫 글의 ‘댓글 더 보기’를 각각 누르세요. 글도 최상위 댓글도 20개에서 22개로 늘어납니다. 두 목록 모두 ID 끝자리 003과 002가 페이지 경계를 사이에 두고 시각이 같습니다. |
| 월말과 월초 | 작성자 A의 11월 마지막 글은 `post-001`(11월 30일 23:59:59.999999), 12월 첫 글은 `post-003`(12월 1일 00:00:00)입니다. B의 11월 목록은 비어 있습니다. |

## 다른 목업에서 쓰기

[dataset.js](dataset.js)를 일반 스크립트로 먼저 로드하면 `BapsangMock`을 쓸 수 있습니다. CommonJS에서는 `require('./mock-preview/dataset')`로 같은 데이터를 읽습니다. [프리뷰 코드](preview.js)가 사용 예입니다.

- `listPosts(cursor?)`, `detail(postId)`, `listComments(postId, cursor?)`는 각각 [게시글 목록 DTO](../../backend/src/main/java/com/vani/week4/backend/post/dto/response/PostSummaryResponse.java), [게시글 상세 DTO](../../backend/src/main/java/com/vani/week4/backend/post/dto/response/PostDetailResponse.java), [댓글 DTO](../../backend/src/main/java/com/vani/week4/backend/comment/dto/CommentResponse.java)의 필드를 반환합니다. 두 목록은 [SliceResponse](../../backend/src/main/java/com/vani/week4/backend/global/dto/SliceResponse.java) 형식이며, 다음 페이지에는 앞 응답의 `nextCursor`를 그대로 전달합니다.
- API 형태의 목록에는 사진이 없습니다. 상세의 `contentDetail.postImageUrl`에는 저장소의 `/assets/landing/…` 경로나 `null`이 들어갑니다. 글 작성자 사진 키는 `authorProfileUrl`, 댓글 작성자 사진 키는 `authorProfileImageUrl`입니다.
- 목업 전용 `fixture`에는 작성자 A/B, 글 22개, 댓글 25개(최상위 23개와 답글 2개)가 있습니다. `authorId` 및 댓글 원본의 `postId`로 관계를 찾을 수 있습니다. `listPosts(null, { authorId: 'A', month: '2026-12' })`는 프리뷰 전용 필터입니다. 월은 고정된 한국 현지 시각 문자열의 연·월로 분류합니다. 서버의 월별 조회 정책은 [#44](https://github.com/SuperSon7/Bapsang/issues/44)에서 다룹니다.

## 자동 검증

`apps/frontend`에서 `npm ci` 후 `npm test -- --runInBand`를 실행하세요. [데이터 테스트](dataset.test.js)는 작성자·부모 댓글 연결, 그룹과 깊이, 댓글 수, 이미지 파일, 두 목록의 정렬·페이지 경계, 월별 필터 및 새로 로드한 모듈의 응답 일치를 확인합니다.
