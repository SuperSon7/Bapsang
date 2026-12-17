const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const output = 'docs/agent/screenshots/issue-41';
const items = Array.from({ length: 8 }, (_, i) => ({ postId: String(i + 1), title: `검증용 가족 레시피 ${i + 1}`, createdAt: '2026-12-01T12:00:00', author: { nickname: '테스트 작성자' }, stats: { likeCount: 2, commentCount: 1, viewCount: 3 } }));
(async () => {
    fs.mkdirSync(output, { recursive: true });
    const browser = await chromium.launch({ channel: 'msedge', headless: true });
    const results = [];
    try {
        for (const width of [375, 1279, 1280, 1440]) {
            const page = await browser.newPage({ viewport: { width, height: 900 } });
            const errors = [];
            page.on('pageerror', error => errors.push(error.message));
            let state = 'data', calls = 0;
            await page.route('**/api/v1/posts*', async route => {
                calls++;
                if (state === 'error') return route.fulfill({ status: 500, json: {} });
                if (state === 'loading') await new Promise(resolve => setTimeout(resolve, 1500));
                return route.fulfill({ json: { items: state === 'empty' ? [] : items, hasMore: false } });
            });
            const go = () => page.goto(process.env.UI_BASE || 'http://localhost:3388');
            await go();
            await page.locator('.post-card').first().waitFor();
            const columns = await page.locator('.post-grid-container').evaluate(el => getComputedStyle(el).gridTemplateColumns.split(' ').length);
            assert.equal(columns, width === 375 ? 1 : width === 1279 ? 3 : 4);
            assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
            assert.equal(await page.locator('.card-image:visible, .category-badge:visible, .card-excerpt:visible').count(), 0);
            assert.equal(await page.locator('.view-number:visible').count(), items.length);
            assert.equal(await page.locator('.view-number').first().innerText(), '3');
            await page.screenshot({ path: `${output}/data-${width}.png`, fullPage: true });
            const opener = page.locator('.post-card-inner').first();
            await opener.focus();
            await page.keyboard.press('Enter');
            assert.equal(await page.locator('#post-modal').evaluate(el => el.open), true);
            assert.equal(await page.locator('.modal-close').evaluate(button => document.activeElement === button), true);
            await page.screenshot({ path: `${output}/preview-${width}.png` });
            await page.keyboard.press('Escape');
            assert.equal(await opener.evaluate(button => document.activeElement === button), true);
            const nextCard = page.locator('.post-card-inner').nth(1);
            await nextCard.click();
            assert.equal(await page.locator('.modal-title').innerText(), items[1].title);
            await page.locator('.modal-close').click();
            assert.equal(await nextCard.evaluate(button => document.activeElement === button), true);
            state = 'empty'; await go();
            await page.locator('#empty-action').waitFor({ state: 'visible' });
            assert.equal(await page.locator('#end-of-list-message').isVisible(), false);
            await page.screenshot({ path: `${output}/empty-${width}.png` });
            state = 'error'; await go();
            await page.locator('#feed-retry').waitFor({ state: 'visible' });
            const failedCalls = calls;
            await page.mouse.wheel(0, 1000);
            await page.waitForTimeout(200);
            assert.equal(calls, failedCalls);
            await page.screenshot({ path: `${output}/error-${width}.png` });
            state = 'loading';
            await page.locator('#feed-retry').click();
            assert.equal(await page.locator('.post-grid-container').getAttribute('aria-busy'), 'true');
            await page.screenshot({ path: `${output}/loading-${width}.png` });
            await page.locator('.post-card').first().waitFor();
            assert.equal(await page.locator('#feed-retry').isVisible(), false);
            assert.deepEqual(errors, []);
            results.push({ width, columns, calls });
            await page.close();
        }
        fs.writeFileSync(`${output}/checks.json`, JSON.stringify(results, null, 2));
        console.log('PASS: 20 captures, grid 1/3/4/4, real fields only, empty/error/retry/loading, dialog keyboard');
    } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
