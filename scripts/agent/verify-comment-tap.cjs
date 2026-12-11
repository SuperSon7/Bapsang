const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const assert = require('node:assert/strict');
(async () => {
    const browser = await chromium.launch({ channel: 'msedge', headless: true });
    try {
        for (let run = 1; run <= 3; run++) {
            const page = await browser.newPage({ viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true });
            let writes = 0;
            await page.addInitScript(() => {
                localStorage.setItem('accessToken', 'browser-fixture');
                localStorage.setItem('currentUser', JSON.stringify({ nickname: 'owner' }));
            });
            await page.route('**/api/v1/posts/1', route => route.fulfill({ json: {
                postId: '1', title: 'Tap verification', author: { nickname: 'owner' },
                createdAt: '2026-12-01T12:00:00', contentDetail: { content: 'Recipe body. '.repeat(150) },
                stats: { likeCount: 0, viewCount: 0, commentCount: 0, isLiked: false }
            } }));
            await page.route('**/api/v1/posts/1/comments*', route => {
                if (route.request().method() === 'POST') {
                    writes++;
                    return route.fulfill({ json: { commentId: 'new', content: 'one tap', author: { nickname: 'owner' }, createdAt: '2026-12-01T12:00:00' } });
                }
                return route.fulfill({ json: { items: [], hasMore: false } });
            });
            await page.goto(`${process.env.UI_BASE || 'http://localhost:3395'}/post/1`);
            await page.waitForFunction(() => document.getElementById('comment-status').textContent.includes('첫 댓글'));
            await page.evaluate(() => document.fonts.ready);
            await page.locator('#comment-input').fill('one tap');
            await page.evaluate(() => {
                const button = document.getElementById('comment-submit-btn');
                window.scrollTo({ top: scrollY + button.getBoundingClientRect().top - (innerHeight - 50), behavior: 'instant' });
            });
            assert.equal(await page.evaluate(() => document.activeElement.id), 'comment-input');
            assert.equal(await page.locator('.post-stats').isVisible(), false);
            const button = await page.locator('#comment-submit-btn').boundingBox();
            const bar = await page.locator('.post-stats').boundingBox();
            assert.ok(button.y + button.height / 2 >= bar.y, 'tap exercises the reaction-bar overlap area');
            await page.touchscreen.tap(button.x + button.width / 2, button.y + button.height / 2);
            await page.locator('[data-comment-id="new"]').waitFor();
            assert.equal(writes, 1);
            assert.equal(await page.locator('[data-comment-id="new"]').count(), 1);
            assert.equal(await page.locator('#comment-input').inputValue(), '');
            assert.equal(await page.locator('.post-stats').isVisible(), false);
            await page.locator('[data-comment-id="new"] .more-btn').tap();
            await page.locator('[data-comment-id="new"] .edit-btn').tap();
            await page.locator('.comment-edit-textarea').waitFor();
            assert.equal(await page.locator('.post-stats').isVisible(), false);
            await page.locator('#post-title').click();
            assert.equal(await page.locator('.post-stats').isVisible(), true);
            await page.close();
        }
        console.log('PASS: three 375px touch runs, one unprepared tap sends one POST, one comment; form focus hides bar and outside focus restores it');
    } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
