const { parseHTML } = require('linkedom');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const browserModules = require('./test/browser-modules.cjs');

test('scroll, more and retry share one request and keep the original cursor and order', async () => {
    const html = readFileSync(path.join(__dirname, 'public/index.html'), 'utf8');
    const { document } = parseHTML(html);
    const element = id => document.getElementById(id);
    let intersect;
    class Observer {
        constructor(callback) { intersect = ratio => callback([{ isIntersecting: true, intersectionRatio: ratio }]); }
        observe(target) { expect(target).toBe(element('infinite-scroll-trigger')); }
    }
    const { mountFeedPager } = await browserModules({
        IntersectionObserver: Observer, console: { error: jest.fn() },
    })('/src/features/posts/feed/feedPager.js');
    const cursor = { id: 'post-003', createdAt: '2026-12-01T00:00:00.000000' };
    const first = { postId: cursor.id };
    const next = { postId: 'post-002' };
    let rejectNext;
    const getPosts = jest.fn()
        .mockResolvedValueOnce({ items: [first], nextCursor: cursor, hasMore: true })
        .mockImplementationOnce(() => new Promise((_, reject) => { rejectNext = reject; }))
        .mockResolvedValueOnce({ items: [first, next], hasMore: false });
    const renderCard = post => {
        const card = document.createElement('button');
        card.dataset.postId = post.postId;
        return card;
    };
    const settle = () => new Promise(resolve => setImmediate(resolve));
    mountFeedPager(document, { getPosts, renderCard, refreshIcons: jest.fn() });
    await settle();
    intersect(0.05);
    expect(getPosts).toHaveBeenCalledTimes(1);
    intersect(0.1);
    intersect(0.5);
    element('feed-more').click();
    expect(getPosts).toHaveBeenCalledTimes(2);
    rejectNext(new Error('offline'));
    await settle();
    intersect(1);
    expect(getPosts).toHaveBeenCalledTimes(2);
    expect(element('feed-retry').hidden).toBe(false);
    element('feed-retry').click();
    element('feed-retry').click();
    await settle();
    intersect(1);
    element('feed-more').click();
    expect(getPosts.mock.calls).toEqual([
        [undefined, undefined, 20], [cursor.id, cursor.createdAt, 20], [cursor.id, cursor.createdAt, 20],
    ]);
    const grid = document.querySelector('.post-grid-container');
    expect(Array.from(grid.children, card => card.dataset.postId)).toEqual([first.postId, next.postId]);
    expect(grid.getAttribute('aria-busy')).toBe('false');
    expect(element('feed-more').hidden).toBe(true);
});
