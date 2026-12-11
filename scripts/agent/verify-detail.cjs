const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
(async () => {
    const output = 'docs/agent/screenshots/issue-43';
    fs.mkdirSync(output, { recursive: true });
    const browser = await chromium.launch({ channel: 'msedge', headless: true });
    try {
        for (const width of [375, 1279, 1280, 1440]) {
            const page = await browser.newPage({ viewport: { width, height: 900 } });
            const errors = [];
            page.on('pageerror', e => errors.push(e.message));
            let state = 'data', commentState = 'empty';
            await page.addInitScript(() => {
                localStorage.setItem('accessToken', 'browser-fixture');
                localStorage.setItem('currentUser', JSON.stringify({ id: 'test', nickname: 'test' }));
            });
            let lead = '어머니의 레시피를 기록하는 검증용 본문입니다.';
            await page.route('**/api/v1/posts/1', route => route.fulfill(state === 'missing' ? { status: 404, json: {} } : { json: { postId: '1', title: '검증용 가족 레시피', author: { nickname: '테스트 작성자' }, createdAt: '2026-12-01T12:00:00', contentDetail: { content: `${lead}\n\n${'재료와 만드는 순서를 기록합니다. '.repeat(70)}` }, stats: { likeCount: 2, viewCount: 3, commentCount: 0, isLiked: false } } }));
            await page.route('**/api/v1/posts/1/comments*', route => route.fulfill(route.request().method() === 'POST' ? { json: { commentId: 'new', content: 'new comment', author: { nickname: 'test' }, createdAt: '2026-12-01T12:00:00' } } : commentState === 'error' ? { status: 500, json: {} } : { json: { items: [] } }));
            await page.goto(`${process.env.UI_BASE || 'http://localhost:3388'}/post/1`);
            await page.locator('#post-container').waitFor({ state: 'visible' });
            assert.equal(await page.locator('#post-lead').textContent(), lead);
            assert.equal(await page.locator('#post-img').isVisible(), false);
            assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
            assert.equal(await page.locator('.post-stats').evaluate(el => getComputedStyle(el).position), width === 375 ? 'fixed' : 'static');
            await page.screenshot({ path: `${output}/detail-${width}.png` });
            await page.locator('.comment-jump').click();
            assert.equal(await page.evaluate(() => document.activeElement.id), 'comment-input');
            await page.screenshot({ path: `${output}/comment-focus-${width}.png` });
            if (width === 375) assert.equal(await page.locator('.post-stats').isVisible(), false);
            await page.locator('#comment-submit-btn').focus();
            await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
            const input = await page.locator('#comment-input').boundingBox();
            const bar = await page.locator('.post-stats').boundingBox();
            if (width === 375) assert.ok(input.y + input.height <= bar.y);
            for (commentState of ['empty', 'error']) {
                await page.reload();
                await page.waitForFunction(state => {
                    const status = document.getElementById('comment-status').textContent;
                    return state === 'empty' ? status.includes('첫 댓글') : status.includes('다시 시도');
                }, commentState);
                await page.locator('#comment-input').fill('new comment');
                // Restore the reaction bar before Playwright calculates the click position.
                await page.locator('#comment-submit-btn').focus();
                await page.locator('#comment-submit-btn').click();
                await page.locator('[data-comment-id="new"]').waitFor();
                assert.equal(await page.locator('#comment-status').textContent(), '');
                await page.locator('[data-comment-id="new"] .more-btn').click();
                await page.locator('[data-comment-id="new"] .edit-btn').click();
                await page.locator('.comment-edit-textarea').waitFor();
            }
            commentState = 'empty';
            lead = 'a'.repeat(179) + String.fromCodePoint(0x1f372).repeat(2);
            await page.reload();
            await page.locator('#post-container').waitFor({ state: 'visible' });
            assert.equal(await page.locator('#post-lead').textContent(), 'a'.repeat(179) + String.fromCodePoint(0x1f372) + String.fromCodePoint(0x2026));
            state = 'missing'; await page.reload();
            await page.waitForFunction(() => document.getElementById('post-status').textContent.includes('찾을 수 없는'));
            assert.equal(await page.locator('.post-stats').isVisible(), false);
            await page.screenshot({ path: `${output}/missing-${width}.png` });
            assert.deepEqual(errors, []);
            await page.close();
        }
        console.log('PASS: 12 captures, lead from actual body, responsive reaction bar, input clearance, 404 and keyboard');
    } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
