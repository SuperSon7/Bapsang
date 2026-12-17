# 프런트엔드 응답 계약

| 응답 | 서버가 보내는 값 | #62 목업 또는 화면과의 차이 |
| --- | --- | --- |
| 게시글 목록 | `postId, title, createdAt, author, stats`. 작성자 사진은 `authorProfileUrl: string\|null`. 집계는 `likeCount, commentCount, viewCount` | #62 목록과 일치. 카드의 `postImageUrl, category, excerpt`는 선택적 표시 필드다. |
| 게시글 상세·생성·수정 | 목록 필드에 `updatedAt: string\|null`, `contentDetail.{content,postImageUrl}`, `stats.isLiked`가 추가된다. 사진 URL은 null 가능 | #62는 수정 시각을 생성 시각으로 채우고 사진은 로컬 경로 또는 null로 준다. 서버 생성 직후에는 수정 시각이 null일 수 있다. |
| 댓글 목록 항목·생성 | `commentId, parentId, commentGroup, content, createdAt, depth, author, status, replies, hasMore, replyCount`. 루트의 부모 ID와 삭제 댓글의 작성자는 null. 작성자 사진 키는 `authorProfileImageUrl` | #62는 ACTIVE만 생성한다. 서버는 BLOCKED·REPORTED·DELETED도 정의한다. 삭제된 부모도 답글을 가질 수 있다. 수정 응답은 `{id,content,updatedAt}`이다. |
| 목록 봉투 | `items, nextCursor, hasMore`. 다음 페이지가 있으면 `{id,createdAt}`, 마지막이면 null. ID와 소수 초를 포함한 시각 문자열을 함께 전달한다. | #62는 20·21번째 항목의 시각이 같다. `authorId`, 월 필터와 원본 댓글의 `postId`는 목업 관계·검색용이다. |
| 회원·인증 | `/users/me`는 `nickname,email,presignedProfileImageUrl`을 반환하고 사진은 null 가능. 가입은 `{userId}`, 로그인은 본문 `{nickname}`과 Authorization 헤더 | 레거시 프로필 조회 실패 시 브라우저 저장값에는 닉네임만 있을 수 있다. #62의 작성자 ID는 계정 ID가 아니다. 로그인 래퍼는 `{nickname,authHeader}`를 반환한다. |
| 본문 없는 응답과 메시지 | 좋아요·로그아웃·프로필 수정·글/댓글 삭제는 HTTP 204. 브라우저 Axios에서 빈 본문은 빈 문자열이다. 이메일·닉네임·비밀번호 확인과 변경은 성공 안내 문자열을 반환한다. | #62는 읽기 전용이다. 프런트 탈퇴 호출 `PATCH /user/me`와 서버 `PATCH /users/me/withdraw`의 경로 불일치도 유지된다. |

서버 필드는 [Spring 컨트롤러·DTO 및 매퍼](https://github.com/SuperSon7/Bapsang/blob/67c939f/apps/backend/src/main/java/com/vani/week4/backend)에서 확인했다. 목업과의 대조 기준은 [#62의 고정 데이터](https://github.com/SuperSon7/Bapsang/blob/dbc90cd/apps/frontend/mock-preview/README.md)다.

글 생성 통합 테스트는 응답의 제목·본문·작성자 및 사진이 있는 경우의 URL을 검사한다. 기존 로컬 브라우저 검증에서는 이미지 없는 글의 수정이 500을 반환했다. 외부 이미지 서비스의 presign 응답은 프런트에서 사용하는 필드만 문서화한다. [글 생성 테스트](https://github.com/SuperSon7/Bapsang/blob/67c939f/apps/backend/src/test/java/com/vani/week4/backend/post/PostIntegrationTest.java) · [로컬 브라우저 검증](../../../docs/learning/27/browser-verification.md)
