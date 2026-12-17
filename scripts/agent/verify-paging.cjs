const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const assert = require('node:assert/strict');
(async () => {
    const browser = await chromium.launch({ channel: 'msedge', headless: true });
    try {
        const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
        // Exercise the manual fallback without racing automatic intersection requests.
        await page.addInitScript(() => { window.IntersectionObserver = class { observe() {} disconnect() {} }; });
        const errors = []; page.on('pageerror', e => errors.push(e.message));
        const raw = '2026-12-01T12:00:00.123456';
        const item = { postId: '1', title: '커서 검증', createdAt: raw, author: { nickname: '테스트' }, stats: { likeCount: 0, commentCount: 0, viewCount: 0 }, contentDetail: { content: '검증용 본문' } };
        let failFeed = true, failComments = true;
        await page.route('**/api/v1/posts?*', route => {
            const url = new URL(route.request().url());
            if (!url.searchParams.has('cursorId')) return route.fulfill({ json: { items: [item], hasMore: true, nextCursor: { id: '1', createdAt: raw } } });
            assert.equal(url.searchParams.get('cursorId'), '1');
            assert.equal(url.searchParams.get('cursorCreatedAt'), raw);
            if (failFeed) { failFeed = false; return route.fulfill({ status: 500, json: {} }); }
            return route.fulfill({ json: { items: [item, { ...item, postId: '2' }], hasMore: false } });
        });
        await page.goto(process.env.UI_BASE || 'http://localhost:3388');
        await page.locator('#feed-more').waitFor({ state: 'visible' });
        await page.locator('#feed-more').click();
        await page.locator('#feed-retry').click();
        await page.waitForFunction(() => document.querySelectorAll('.post-card').length === 2);
        assert.equal(await page.locator('#feed-more').isVisible(), false);
        const comment = id => ({ commentId: id, content: `댓글 ${id}`, author: { nickname: '테스트' }, createdAt: raw, replies: [] });
        await page.route('**/api/v1/posts/1', route => route.fulfill({ json: item }));
        await page.route('**/api/v1/posts/1/comments*', route => {
            const url = new URL(route.request().url());
            if (!url.searchParams.has('cursorId')) return route.fulfill({ json: { items: [{ ...comment('c1'), author: null, status: 'DELETED', replies: [{ ...comment('r1'), replies: [comment('r2')] }] }], hasMore: true, nextCursor: { id: 'c1', createdAt: raw } } });
            assert.equal(url.searchParams.get('cursorId'), 'c1');
            assert.equal(url.searchParams.get('cursorCreatedAt'), raw);
            if (failComments) { failComments = false; return route.fulfill({ status: 500, json: {} }); }
            return route.fulfill({ json: { items: [comment('c1'), comment('c2')], hasMore: false } });
        });
        await page.goto(`${process.env.UI_BASE || 'http://localhost:3388'}/post/1`);
        await page.locator('#comment-more').waitFor({ state: 'visible' });
        assert.equal(await page.locator('[data-comment-id="r2"]').count(), 1);
        assert.equal(await page.locator('[data-comment-id="c1"] > .comment-actions').isVisible(), false);
        await page.locator('#comment-more').click();
        await page.getByRole('button', { name: '댓글 다시 불러오기' }).waitFor();
        assert.equal(await page.locator('[data-comment-id="r2"]').count(), 1);
        await page.locator('#comment-more').click();
        await page.locator('[data-comment-id="c2"]').waitFor();
        assert.equal(await page.locator('#comment-list > li').count(), 2);
        assert.equal(await page.locator('#comment-more').isVisible(), false);
        await page.route('**/api/v1/posts/1/comments/*', route => route.fulfill({ status: 204 }));
        await page.evaluate(async () => {
            window.authStore.setUser({ nickname: 'owner' });
            window.toast.confirm = async () => true;
            const { renderComment } = await import('/src/features/posts/pages/detail/commentSection.js');
            const row = id => ({ commentId: id, content: id, author: { nickname: 'owner' }, createdAt: '2026-12-01', replies: [] });
            const root = { ...row('root'), replies: [{ ...row('middle'), replies: [row('leaf')] }] };
            document.getElementById('comment-list').appendChild(renderComment(root));
        });
        for (const id of ['middle', 'root']) {
            const row = page.locator(`[data-comment-id="${id}"]`);
            await row.locator(':scope > .comment-actions .more-btn').click();
            await row.locator(':scope > .comment-actions .delete-btn').click();
            await page.waitForFunction(id => document.querySelector(`[data-comment-id="${id}"] > .comment-actions`).hidden, id);
            assert.equal(await page.locator('[data-comment-id="leaf"]').count(), 1);
            assert.equal(await page.locator('[data-comment-id="leaf"] > .comment-actions').isVisible(), true);
        }
        assert.deepEqual(errors, []);
        for (const scenario of ['retry', 'delayed-empty', 'retry-before-post-response']) {
            const creation = await browser.newPage();
            await creation.addInitScript(() => {
                localStorage.setItem('accessToken', 'test-only');
                localStorage.setItem('currentUser', JSON.stringify({ nickname: 'owner' }));
            });
            const created = { ...comment('new'), author: { nickname: 'owner' } };
            let reads = 0, release, releasePost;
            const postResponse = new Promise(resolve => { releasePost = resolve; });
            const heldRead = new Promise(resolve => { release = resolve; });
            await creation.route('**/api/v1/posts/1', route => route.fulfill({ json: item }));
            await creation.route('**/api/v1/posts/1/comments*', async route => {
                if (route.request().method() === 'POST') {
                    if (scenario === 'retry-before-post-response') await postResponse;
                    return route.fulfill({ json: created });
                }
                reads++;
                if (reads === 1 && scenario !== 'delayed-empty') return route.fulfill({ status: 500, json: {} });
                if (scenario === 'delayed-empty') await heldRead;
                return route.fulfill({ json: { items: scenario === 'delayed-empty' ? [] : [created, comment('old')], hasMore: false } });
            });
            await creation.goto(`${process.env.UI_BASE || 'http://localhost:3388'}/post/1`);
            if (scenario !== 'delayed-empty') await creation.getByRole('button', { name: '댓글 다시 불러오기' }).waitFor();
            else await creation.waitForFunction(() => document.getElementById('comment-more').disabled);
            await creation.locator('#comment-input').fill('new comment');
            const posting = creation.waitForRequest(req => req.method() === 'POST' && req.url().includes('/comments'));
            await creation.locator('#comment-submit-btn').click();
            await posting;
            if (scenario === 'retry-before-post-response') {
                await creation.locator('#comment-more').click();
                await creation.locator('#comment-list > [data-comment-id="old"]').waitFor();
                releasePost();
            }
            await creation.waitForFunction(() => document.getElementById('comment-input').value === '');
            if (scenario === 'retry') await creation.locator('#comment-more').click();
            if (scenario === 'delayed-empty') release();
            await creation.waitForFunction(() => !document.getElementById('comment-more').disabled);
            assert.equal(await creation.locator('#comment-list > [data-comment-id="new"]').count(), 1);
            assert.equal(await creation.locator('#comment-status').textContent(), '');
            assert.equal(await creation.locator('#comment-list > li').count(), scenario === 'delayed-empty' ? 1 : 2);
            await creation.close();
        }
        console.log('PASS: feed/comment retry preserves rows, raw microsecond cursors forwarded, duplicate roots suppressed, null author and nested replies render');
    } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
