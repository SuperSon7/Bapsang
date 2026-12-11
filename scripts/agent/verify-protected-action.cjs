const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
(async () => {
    const output = 'docs/agent/screenshots/issue-46';
    fs.mkdirSync(output, { recursive: true });
    const browser = await chromium.launch({ channel: 'msedge', headless: true });
    try {
        for (const width of [375, 1279, 1280, 1440]) {
            const page = await browser.newPage({ viewport: { width, height: 900 } });
            let mutations = 0;
            await page.route('**/api/v1/**', route => {
                if (route.request().method() !== 'GET') mutations++;
                const json = route.request().url().includes('/comments') ? { items: [] } : { postId: '1', title: '검증용 레시피', author: { nickname: '테스트 작성자' }, contentDetail: { content: '검증용 본문' }, createdAt: '2026-12-01T12:00:00', stats: { likeCount: 2, viewCount: 1, commentCount: 0, isLiked: false } };
                return route.fulfill({ json });
            });
            const base = process.env.UI_BASE || 'http://localhost:3389';
            await page.goto(`${base}/post/1?source=feed`);
            await page.locator('#post-title').filter({ hasText: '검증용' }).waitFor();
            await page.locator('#comment-input').fill('돌아와서 이어 쓸 댓글');
            await page.locator('#post-title').click();
            await page.locator('#like-button').click();
            await page.locator('.login-prompt').waitFor();
            assert.equal(await page.locator('#post-likes').textContent(), '2');
            await page.screenshot({ path: `${output}/login-prompt-${width}.png` });
            await page.keyboard.press('Escape');
            assert.equal(await page.evaluate(() => document.activeElement.id), 'like-button');
            await page.locator('#comment-submit-btn').click();
            const href = await page.locator('[data-login]').getAttribute('href');
            assert.equal(new URL(href, base).searchParams.get('redirect'), '/post/1?source=feed');
            await page.locator('[data-login]').click();
            await page.waitForURL('**/login?**');
            assert.equal(await page.evaluate(() => JSON.parse(sessionStorage.getItem('bapsang-comment-draft:1')).content), '돌아와서 이어 쓸 댓글');
            await page.goto(`${base}/post/1?source=feed`);
            await page.waitForFunction(() => document.getElementById('comment-input').value === '돌아와서 이어 쓸 댓글');
            assert.equal(mutations, 0);
            assert.equal(await page.evaluate(() => sessionStorage.getItem('bapsang-comment-draft:1')), null);
            await page.goto(base);
            await page.locator('.create-post-btn').click();
            await page.locator('.login-prompt').waitFor();
            assert.equal(new URL(await page.locator('[data-login]').getAttribute('href'), base).searchParams.get('redirect'), '/post');
            await page.close();
        }
        console.log('PASS: four prompt viewports, no guest writes/replayed likes, query return, draft restored once, Escape and write gate');
    } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
