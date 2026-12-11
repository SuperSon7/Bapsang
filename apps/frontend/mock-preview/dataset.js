/* Browser classic script and CommonJS entry for the same offline fixture. */
const BapsangMock = (() => {
  const authors = {
    A: { nickname: '떡국집막내' },
    B: { nickname: '누룽지언니' }
  };
  const photo = name => '/assets/landing/' + name + '.jpg';
  // The numbers are assigned recipe IDs, independent of row position.
  const recipes = [
    [1, 'A', '월말의 김치볶음밥', '남은 김치를 잘게 썰어 팬 바닥에 밥을 눌렸어요.', 'kimchi_rice'],
    [2, 'B', '자정에 끓인 배춧국', '알배추 속잎을 된장 국물에 넣고 한소끔 끓였어요.'],
    [3, 'A', '첫날의 들깨 미역국', '달이 바뀌는 밤, 들깻가루를 한 숟갈 풀었어요.'],
    [4, 'B', '보리차로 지은 솥밥', '물 대신 연한 보리차를 부어 고소해요.'],
    [5, 'A', '반숙 달걀장', '노른자가 흐를 때 꺼내 간장에 재웠어요.'],
    [6, 'B', '부추 듬뿍 감자전', '갈아 둔 감자에 부추를 섞어 얇게 부쳤어요.'],
    [7, 'A', '잔멸치 주먹밥', '볶은 멸치와 깨를 넣고 한입 크기로 뭉쳤어요.'],
    [8, 'B', '대파 두부조림', '두툼한 두부 밑에 대파를 깔면 눌어붙지 않아요.'],
    [9, 'A', '도시락 속 봄동쌈', '된장을 따로 담아 점심 직전에 싸 먹었어요.', 'picnic'],
    [10, 'B', '무청 시래기국', '시래기는 줄기를 먼저 넣어 푹 익혔어요.'],
    [11, 'A', '깻잎 김치전', '마지막 반죽에 잘게 썬 깻잎을 넣었어요.'],
    [12, 'B', '애호박 새우젓볶음', '호박이 살짝 투명해지면 불을 꺼요.'],
    [13, 'A', '콩나물 비빔밥', '콩나물 삶은 물로 밥물을 잡았어요.'],
    [14, 'B', '동치미 국수', '찬 동치미에 국수를 말고 배를 얇게 얹었어요.'],
    [15, 'A', '참기름 묵무침', '묵이 부서지지 않게 양념을 마지막에 끼얹었어요.'],
    [16, 'B', '단호박죽', '찐 호박을 으깨고 찹쌀가루를 조금씩 풀었어요.'],
    [17, 'A', '달걀말이 꼬투리', '도시락을 싸고 남은 양 끝이 제 아침이에요.'],
    [18, 'B', '황태 무국', '썬 무와 황태를 들기름에 먼저 볶았어요.'],
    [19, 'A', '누룽지 숭늉', '솥 바닥에 물을 붓고 구수한 향이 날 때까지 기다려요.'],
    [20, 'B', '김치볶음밥의 바삭한 가장자리', '밥을 넓게 펴고 한 번만 뒤집어 봤어요.', 'kimchi_rice'],
    [21, 'B', '사진 찍기 전에 먹은 간장비빔밥', '따뜻한 밥에 간장과 참기름만 둘렀어요.'],
    [22, 'A', '둘이 나눈 들깨 떡국', '떡을 불리는 동안 육수를 냈어요. 들깨는 상에 내기 직전에 넣어요.', 'ricecake']
  ];
  const key = (prefix, number) => prefix + '-' + String(number).padStart(3, '0');
  const two = number => String(number).padStart(2, '0');
  function postTime(n) {
    if (n === 1) return '2026-11-30T23:59:59.999999';
    if (n <= 3) return '2026-12-01T00:00:00.000000';
    return '2026-12-01T08:' + two(n) + ':00.000000';
  }
  const posts = recipes.map(([n, authorId, title, content, image]) => ({
    postId: key('post', n), authorId, title, content, postImageUrl: image ? photo(image) : null,
    createdAt: postTime(n)
  }));
  const roots = [
    [1, '저는 마지막에 김을 얹어요.'], [2, '들깻가루는 거피한 걸 쓰셨나요?'],
    [3, '불린 떡이라 금방 익겠네요.'], [4, '무를 넣은 육수도 어울렸어요.'],
    [5, '오늘 아침 메뉴로 정했어요.'], [6, '대파 대신 쪽파도 좋더라고요.'],
    [7, '달걀지단 얇게 부치는 연습 중이에요.'], [8, '국물 조금 남겨서 내일 밥 말아야겠어요.'],
    [9, '표고버섯을 더해 봤어요.'], [10, '저희 집은 찬물에서 떡을 불려요.'],
    [11, '간은 국간장 한 숟갈이면 될까요?'], [12, '겨울 아침에 딱이네요.'],
    [13, '두 그릇 분량이라 따라 하기 좋았어요.'], [14, '남은 떡은 소분해서 얼렸어요.'],
    [15, '볶은 깨를 올려도 맛있어요.'], [16, '멸치 대신 다시마를 썼어요.'],
    [17, '저는 후추를 살짝 뿌려요.'], [18, '육수를 미리 끓여 두니 간편하네요.'],
    [19, '떡이 말랑해지는 시간도 알려 주세요.'], [20, '부모님께 한 그릇 가져다드렸어요.'],
    [21, '고명을 따로 내니 예뻐요.'], [22, '들깨는 언제 넣으셨어요?']
  ];
  const comments = roots.map(([n, content]) => ({
    commentId: key('comment', n), postId: 'post-022', authorId: n % 2 ? 'A' : 'B', parentId: null, content,
    createdAt: '2026-12-01T09:' + two(n === 2 ? 3 : n) + ':00.123456'
  }));
  comments.push(
    { commentId: 'reply-001', postId: 'post-022', authorId: 'A', parentId: 'comment-022', content: '불을 끈 뒤에 넣었어요.', createdAt: '2026-12-01T09:23:00.000000' },
    { commentId: 'reply-002', postId: 'post-022', authorId: 'B', parentId: 'reply-001', content: '그렇게 하니 향이 남네요!', createdAt: '2026-12-01T09:24:00.000000' },
    { commentId: 'comment-023', postId: 'post-020', authorId: 'A', parentId: null, content: '저도 가장자리부터 먹어요.', createdAt: '2026-12-01T10:00:00.000000' }
  );

  function page(rows, idField, cursor) {
    const byKey = (a, b) => a < b ? -1 : a > b ? 1 : 0;
    const sorted = [...rows].sort((a, b) => byKey(b.createdAt, a.createdAt) || byKey(b[idField], a[idField]));
    const remaining = cursor ? sorted.filter(row => row.createdAt < cursor.createdAt ||
      (row.createdAt === cursor.createdAt && row[idField] < cursor.id)) : sorted;
    const items = remaining.slice(0, 20);
    const last = items.at(-1);
    const hasMore = remaining.length > items.length;
    return { items, nextCursor: hasMore ? { id: last[idField], createdAt: last.createdAt } : null, hasMore };
  }

  function summary(post) {
    const { postId, title, createdAt, authorId } = post;
    const commentCount = comments.filter(comment => comment.postId === postId).length;
    return { postId, title, createdAt, author: { nickname: authors[authorId].nickname, authorProfileUrl: null },
      stats: { likeCount: 0, commentCount, viewCount: 1 } };
  }

  function detail(postId) {
    const post = posts.find(row => row.postId === postId);
    if (!post) return null;
    const dto = summary(post);
    return { ...dto, updatedAt: post.createdAt, contentDetail: { content: post.content, postImageUrl: post.postImageUrl },
      stats: { ...dto.stats, isLiked: false } };
  }

  function thread(row, group = row.commentId, depth = 0) {
    const replies = comments.filter(child => child.parentId === row.commentId).map(child => thread(child, group, depth + 1));
    const descendants = nodes => nodes.reduce((count, node) => count + 1 + descendants(node.replies), 0);
    return { commentId: row.commentId, parentId: row.parentId, content: row.content, commentGroup: group, createdAt: row.createdAt,
      depth, author: { nickname: authors[row.authorId].nickname, authorProfileImageUrl: null }, status: 'ACTIVE',
      replies, hasMore: false, replyCount: depth === 0 ? descendants(replies) : 0 };
  }

  function listPosts(cursor = null, { authorId, month } = {}) {
    const rows = posts.filter(post => (!authorId || authorId === post.authorId) && (!month || post.createdAt.startsWith(month)));
    const slice = page(rows, 'postId', cursor);
    return { ...slice, items: slice.items.map(summary) };
  }

  function listComments(postId, cursor = null) {
    const slice = page(comments.filter(row => row.postId === postId && !row.parentId), 'commentId', cursor);
    return { ...slice, items: slice.items.map(row => thread(row)) };
  }

  // A consuming mockup may sort a DTO slice. Keep the shared source read-only.
  function freezeSource(value) {
    for (const child of Object.values(value)) {
      if (child && typeof child === 'object') freezeSource(child);
    }
    return Object.freeze(value);
  }
  return { fixture: freezeSource({ authors, posts, comments }), listPosts, detail, listComments };
})();
if (typeof module !== 'undefined') module.exports = BapsangMock;
