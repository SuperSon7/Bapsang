const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { fixture, listPosts, detail, listComments } = require('./dataset');

function allPages(read, idField) {
  const items = [];
  const cursors = new Set();
  let cursor = null;
  do {
    const page = read(cursor);
    items.push(...page.items);
    cursor = page.nextCursor;
    if (page.hasMore) {
      expect(page.items).toHaveLength(20);
      const last = page.items.at(-1);
      expect(cursor).toEqual({ id: last[idField], createdAt: last.createdAt });
      expect(cursors.has(cursor.id)).toBe(false);
      cursors.add(cursor.id);
    } else {
      expect(cursor).toBeNull();
      expect(page.items.length).toBeLessThanOrEqual(20);
    }
  } while (cursor);
  return items;
}

test('the original stories, IDs, dates, relationships and entire first feed page stay unchanged', () => {
  const ids = new Set(Array.from({ length: 22 }, (_, i) => 'post-' + String(i + 1).padStart(3, '0')));
  const originalPosts = fixture.posts.filter(row => ids.has(row.postId));
  const legacy = { authors: { A: fixture.authors.A, B: fixture.authors.B }, posts: originalPosts,
    comments: fixture.comments.filter(row => ids.has(row.postId)) };
  const hash = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');
  // Snapshots of the fixture and first DTO page on the original PR head 136efbd.
  expect(hash(legacy)).toBe('2dd2582a6a3ca12604a8ae5da17dbe2f6c9ebbc34f533e4f2da2322db304d880');
  expect(hash(listPosts())).toBe('81a5403f04bfdfd9f0a5ad20a51fe0d4d817aff3ac581d82712b5e262fd1df59');
  for (const row of fixture.posts.filter(row => !ids.has(row.postId))) {
    expect(row.createdAt < '2026-11-30T23:59:59.999999').toBe(true);
  }
  expect(listPosts(listPosts().nextCursor).items.slice(0, 2).map(row => row.postId)).toEqual(['post-002', 'post-001']);
});

test('complete feeds and comment slices cross the original timestamp ties without skipping IDs', () => {
  const posts = allPages(listPosts, 'postId');
  const roots = allPages(cursor => listComments('post-022', cursor), 'commentId');
  const ordered = [...fixture.posts].sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.postId.localeCompare(a.postId));
  expect(posts.map(row => row.postId)).toEqual(ordered.map(row => row.postId));
  expect(roots.map(row => row.commentId)).toEqual(fixture.comments.filter(row => !row.parentId && row.postId === 'post-022').map(row => row.commentId).reverse());
  expect(roots).toHaveLength(22);
  for (const rows of [posts, roots]) expect(rows[19].createdAt).toBe(rows[20].createdAt);
});

test('the archive spans seasons, publishes for every author and contains distinct recipes and conversations', () => {
  const { authors, posts, comments } = fixture;
  expect(Object.keys(authors).length).toBeGreaterThanOrEqual(10);
  expect(posts.length).toBeGreaterThanOrEqual(120);
  expect(comments.length).toBeGreaterThanOrEqual(350);
  expect(new Set(posts.map(row => row.postId)).size).toBe(posts.length);
  for (const texts of [posts.map(row => row.title), posts.map(row => row.content), comments.map(row => row.content)]) {
    const withoutNumbering = texts.map(text => text.replace(/\d+/g, '').trim());
    expect(new Set(withoutNumbering).size).toBe(texts.length);
  }
  const months = [...new Set(posts.map(row => row.createdAt.slice(0, 7)))];
  expect(months.length).toBeGreaterThanOrEqual(6);
  for (const authorId of Object.keys(authors)) {
    const authored = posts.filter(row => row.authorId === authorId);
    expect(authored.length).toBeGreaterThan(0);
    for (const month of months) {
      const result = allPages(cursor => listPosts(cursor, { month, authorId }), 'postId');
      expect(result.map(row => row.postId).sort()).toEqual(authored.filter(row => row.createdAt.startsWith(month)).map(row => row.postId).sort());
    }
  }
  expect(listPosts(null, { authorId: 'B', month: '2026-11' }).items).toEqual([]);
  const repliesToReplies = comments.filter(row => comments.some(parent => parent.commentId === row.parentId && parent.parentId));
  expect(new Set(repliesToReplies.map(row => row.postId)).size).toBeGreaterThan(10);
});

test('every author, attached comment and ancestor resolves on the same post', () => {
  const { authors, posts, comments } = fixture;
  expect(new Set(comments.map(row => row.commentId)).size).toBe(comments.length);
  for (const row of [...posts, ...comments]) expect(authors).toHaveProperty(row.authorId);
  for (const row of comments) expect(detail(row.postId)).toBeTruthy();
  for (const { postId } of posts) {
    const seen = new Set();
    function visit(node, parentId, group, depth, earliestTime) {
      expect(seen.has(node.commentId)).toBe(false);
      seen.add(node.commentId);
      const src = comments.find(row => row.commentId === node.commentId);
      expect(src).toMatchObject({ postId, parentId });
      expect(node).toMatchObject({ parentId, commentGroup: group, depth, author: { nickname: authors[src.authorId].nickname } });
      expect(node.createdAt >= earliestTime).toBe(true);
      const descendants = node.replies.reduce((n, child) => n + visit(child, node.commentId, group, depth + 1, node.createdAt), 0);
      expect(node.replyCount).toBe(depth === 0 ? descendants : 0);
      return 1 + descendants;
    }
    const roots = allPages(cursor => listComments(postId, cursor), 'commentId');
    const dto = detail(postId);
    roots.forEach(node => visit(node, null, node.commentId, 0, dto.createdAt));
    expect([...seen].sort()).toEqual(comments.filter(row => row.postId === postId).map(row => row.commentId).sort());
    expect(dto.stats.commentCount).toBe(seen.size);
  }
  const root = listComments('post-022').items[0];
  expect(root.replyCount).toBe(2);
  expect(root.replies[0].replies[0].depth).toBe(2);
});

test('DTO data, local photos, empty states and calendar boundaries match the preview', () => {
  expect(Object.keys(listPosts().items[0]).sort()).toEqual(['author', 'createdAt', 'postId', 'stats', 'title']);
  expect(detail('post-022').author).toEqual({ nickname: fixture.authors.A.nickname, authorProfileUrl: null });
  expect(listComments('post-022').items[0].author).toEqual({ nickname: fixture.authors.B.nickname, authorProfileImageUrl: null });
  for (const { postImageUrl } of fixture.posts.filter(row => row.postImageUrl)) {
    expect(fs.statSync(path.resolve(__dirname, '../public', postImageUrl.slice(1))).isFile()).toBe(true);
  }
  expect(detail('post-021').contentDetail.postImageUrl).toBeNull();
  expect(listComments('post-021')).toEqual({ items: [], nextCursor: null, hasMore: false });
  expect(listPosts(null, { authorId: 'A', month: '2026-11' }).items.map(row => row.postId)).toEqual(['post-001']);
  expect(listPosts(null, { authorId: 'A', month: '2026-12' }).items.at(-1).createdAt).toBe('2026-12-01T00:00:00.000000');
});

test('a fresh load and identical cursor produce byte-identical JSON', () => {
  const render = mock => JSON.stringify([mock.fixture, mock.listPosts(mock.listPosts().nextCursor),
    mock.detail('post-022'), mock.listComments('post-022'), mock.listComments('post-022', mock.listComments('post-022').nextCursor)]);
  const snapshot = render(require('./dataset'));
  listPosts().items.reverse();
  expect(Object.isFrozen(fixture.posts[0])).toBe(true);
  expect(render(require('./dataset'))).toBe(snapshot);
  jest.isolateModules(() => expect(render(require('./dataset'))).toBe(snapshot));
});
