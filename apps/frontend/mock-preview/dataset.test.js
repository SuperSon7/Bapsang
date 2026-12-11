const fs = require('node:fs');
const path = require('node:path');
const { fixture, listPosts, detail, listComments } = require('./dataset');

function allPages(read) {
  const first = read();
  const second = read(first.nextCursor);
  expect(first.items).toHaveLength(20);
  expect(first.hasMore).toBe(true);
  expect(second).toMatchObject({ hasMore: false, nextCursor: null });
  expect(first.items.at(-1).createdAt).toBe(second.items[0].createdAt);
  return [...first.items, ...second.items];
}

test('both slices cross a timestamp tie without duplicating or skipping IDs', () => {
  const posts = allPages(listPosts).map(row => row.postId);
  const roots = allPages(cursor => listComments('post-022', cursor)).map(row => row.commentId);
  expect(posts).toEqual(fixture.posts.map(row => row.postId).reverse());
  expect(roots).toEqual(fixture.comments.filter(row => !row.parentId && row.postId === 'post-022').map(row => row.commentId).reverse());
  for (const ids of [posts, roots]) expect(new Set(ids).size).toBe(22);
});

test('every author, attached comment and ancestor resolves on the same post', () => {
  const { authors, posts, comments } = fixture;
  expect(new Set(comments.map(row => row.commentId)).size).toBe(comments.length);
  for (const row of [...posts, ...comments]) expect(authors).toHaveProperty(row.authorId);
  for (const row of comments) expect(detail(row.postId)).toBeTruthy();
  for (const { postId } of posts) {
    const seen = new Set();
    function visit(node, parentId, group, depth) {
      expect(seen.has(node.commentId)).toBe(false);
      seen.add(node.commentId);
      const src = comments.find(row => row.commentId === node.commentId);
      expect(src).toMatchObject({ postId, parentId });
      expect(node).toMatchObject({ parentId, commentGroup: group, depth, author: { nickname: authors[src.authorId].nickname } });
      node.replies.forEach(child => visit(child, node.commentId, group, depth + 1));
    }
    const page = listComments(postId);
    const roots = page.hasMore ? page.items.concat(listComments(postId, page.nextCursor).items) : page.items;
    roots.forEach(node => visit(node, null, node.commentId, 0));
    expect([...seen].sort()).toEqual(comments.filter(row => row.postId === postId).map(row => row.commentId).sort());
    expect(detail(postId).stats.commentCount).toBe(seen.size);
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
