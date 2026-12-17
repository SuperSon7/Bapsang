const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
(async () => {
    const output = 'docs/agent/screenshots/issue-50'; fs.mkdirSync(output, { recursive: true });
    const browser = await chromium.launch({ channel: 'msedge', headless: true });
    try {
        for (const width of [375, 1279, 1280, 1440]) for (const mode of ['create', 'edit']) {
            const page = await browser.newPage({ viewport: { width, height: 900 } });
            let writes = 0;
            const errors = []; page.on('pageerror', e => errors.push(e.message));
            await page.addInitScript(() => {
                localStorage.setItem('accessToken', 'test-only');
                localStorage.setItem('currentUser', JSON.stringify({ nickname: '테스트' }));
            });
            await page.route('**/api/v1/posts**', async route => {
                if (route.request().method() === 'GET') return route.fulfill({ json: { title: '기존 제목', contentDetail: { content: '기존 내용', postImageUrl: null }, author: { nickname: '테스트' } } });
                writes++; await new Promise(resolve => setTimeout(resolve, 500));
                return route.fulfill({ status: 500, json: {} });
            });
            await page.route('**/uploads/**', route => route.fulfill({ status: 500, json: {} }));
            await page.goto(`${process.env.UI_BASE || 'http://localhost:3388'}${mode === 'edit' ? '/post/1/edit' : '/post'}`);
            const submit = page.locator('button[type="submit"]');
            await page.waitForFunction(() => !document.querySelector('button[type="submit"]').disabled);
            await page.locator('#title').fill('   ');
            await page.locator('#content').fill('');
            await submit.click();
            assert.equal(await page.locator('#title').getAttribute('aria-invalid'), 'true');
            assert.equal(await page.evaluate(() => document.activeElement.id), 'title');
            assert.equal(writes, 0);
            await page.locator('#content').fill('valid body');
            for (const length of [101, 150]) {
                await page.locator('#title').fill('a'.repeat(length));
                await submit.click();
                assert.equal(await page.locator('#title').getAttribute('aria-invalid'), 'true');
                assert.equal(await page.evaluate(() => document.activeElement.id), 'title');
                assert.equal(writes, 0);
            }
            await page.screenshot({ path: `${output}/${mode}-invalid-${width}.png`, fullPage: true });
            await page.locator('#title').fill('a'.repeat(100)); await page.locator('#content').fill('보존할 내용');
            await submit.click();
            assert.equal(await submit.isDisabled(), true);
            await submit.evaluate(button => button.form.requestSubmit());
            await page.waitForFunction(() => document.querySelector('.editor-status').textContent.includes('저장하지 못'));
            assert.equal(await page.locator('#content').inputValue(), '보존할 내용');
            assert.equal(writes, 1);
            await page.waitForTimeout(350);
            await page.screenshot({ path: `${output}/${mode}-failed-${width}.png`, fullPage: true });
            assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
            if (mode === 'edit') {
                await page.locator('#image').setInputFiles({ name: 'test.png', mimeType: 'image/png', buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a9ioAAAAASUVORK5CYII=', 'base64') });
                await page.locator('#new-image-preview').waitFor({ state: 'visible' });
                await submit.click();
                await page.waitForFunction(() => document.querySelector('.editor-status').textContent.includes('사진 업로드에 실패'));
                assert.equal(await page.locator('#content').inputValue(), '보존할 내용');
                assert.equal(await page.locator('#image').evaluate(el => el.files.length), 1);
                assert.equal(writes, 1);
                await page.waitForTimeout(350);
                await page.locator('#remove-new-image').click();
                assert.equal(await page.locator('#new-image-preview').isVisible(), false);

                let reads = 0;
                await page.route('**/api/v1/posts/1', route => {
                    if (route.request().method() !== 'GET') return route.fallback();
                    reads++;
                    return route.fulfill({ status: 503, json: {} });
                });
                await page.reload();
                await page.waitForFunction(() => document.querySelector('.editor-status')?.textContent.includes('불러오지 못'));
                assert.equal(reads, 1);
                assert.equal(await submit.isDisabled(), true);
                await page.locator('#title').fill('저장 차단 확인');
                await page.locator('#content').fill('조회 실패 후에도 유효한 입력');
                await submit.evaluate(button => button.form.requestSubmit());
                assert.equal(await submit.isDisabled(), true);
                assert.equal(await page.locator('.editor-status').textContent(),
                    '레시피를 불러오지 못했어요. 새로고침해 다시 시도해 주세요.');
                assert.equal(writes, 1);
            }
            assert.deepEqual(errors, []);
            await page.close();
        }
        console.log('PASS: 16 editor captures, whitespace validation, first-error focus, one write during duplicate submit, failed-save preservation, image preview cancel, failed initial read blocks writes');
    } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
