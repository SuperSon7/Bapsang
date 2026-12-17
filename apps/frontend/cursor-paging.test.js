const browserModules = require('./test/browser-modules.cjs');

let nextPageCursor, createPager;
beforeEach(async () => {
    ({ nextPageCursor, createPager } = await browserModules({})('/src/shared/utils/cursorPaging.js'));
});

// #62 (dbc90cd): rows 20 and 21 in the feed and in post-022's root comments.
test.each([
    ['post-003', 'post-002', '2026-12-01T00:00:00.000000'],
    ['comment-003', 'comment-002', '2026-12-01T09:03:00.123456'],
])('accepts a different ID at the same timestamp (%s → %s)', (id20, id21, createdAt) => {
    const previous = { id: id20, createdAt };
    const nextCursor = { id: id21, createdAt };
    expect(nextPageCursor({ hasMore: true, nextCursor }, previous)).toEqual(nextCursor);
});

test.each([undefined, {}, { id: 'p' }, { createdAt: 't' }, { id: 'p', createdAt: 't' }])(
    'rejects missing or repeated cursors when more pages are promised', nextCursor => {
        expect(() => nextPageCursor({ hasMore: true, nextCursor }, { id: 'p', createdAt: 't' })).toThrow();
    }
);

test('a terminal page needs no cursor and ignores any leftover one', () => {
    expect(nextPageCursor({ hasMore: false, nextCursor: { id: 'old' } })).toBeNull();
});

test('duplicates are ignored, only explicit retry reuses the last accepted cursor, and done is final', () => {
    const pager = createPager();
    const cursor = { id: 'post-003', createdAt: '2026-12-01T00:00:00.000000' };
    const render = jest.fn();
    expect(pager.state).toBe('idle');
    expect(pager.begin()).toBe(true);
    expect(pager.state).toBe('loading');
    expect(pager.begin()).toBe(false);
    pager.accept({ items: [1], hasMore: true, nextCursor: cursor }, render);
    expect(pager.state).toBe('idle');
    expect(pager.begin()).toBe(true);
    expect(() => pager.accept({ items: [1], hasMore: true, nextCursor: cursor }, render)).toThrow();
    pager.fail();
    expect(render.mock.calls).toEqual([[[1]]]);
    expect(pager.state).toBe('error');
    expect(pager.begin()).toBe(false);
    expect(pager.begin({ retry: true })).toBe(true);
    expect(pager.cursor).toEqual(cursor);
    expect(pager.begin({ retry: true })).toBe(false);
    pager.accept({ items: [], hasMore: false }, render);
    expect(pager.state).toBe('done');
    expect(pager.begin()).toBe(false);
    expect(pager.begin({ retry: true })).toBe(false);
});
