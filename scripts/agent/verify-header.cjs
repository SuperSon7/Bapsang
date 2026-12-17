// Run against an isolated frontend server; fixtures exist only in the browser context.
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');

async function checkLogout(browser, width, route, native) {
    const page = await browser.newPage({ viewport: { width, height: 900 } });
    try {
        const member = { id: 1, nickname: '검증용 회원' };
        const errors = [];
        page.on('pageerror', error => errors.push(error.message));
        await page.addInitScript(user => {
            localStorage.setItem('accessToken', 'test-only');
            localStorage.setItem('currentUser', JSON.stringify(user));
        }, member);
        await page.route('**/api/v1/**', r => r.fulfill({
            json: r.request().url().endsWith('/users/me') ? member : { items: [], hasMore: false },
        }));
        await page.goto((process.env.UI_BASE || 'http://localhost:3388') + route);
        await page.locator('#user-menu-trigger').click();
        const logout = page.locator('#logout-button');
        if (native) {
            const dialog = page.waitForEvent('dialog').then(async modal => {
                const message = modal.message();
                await modal.dismiss();
                assert.equal(message, '정말 로그아웃하시겠습니까?');
            });
            await Promise.all([dialog, logout.click()]);
        } else {
            await logout.click();
            const modal = page.locator('.confirm-modal.show');
            await modal.getByRole('button', { name: '로그아웃' }).waitFor();
            await page.keyboard.press('Escape');
            await page.locator('.confirm-modal').waitFor({ state: 'detached' });
        }
        assert.equal(new URL(page.url()).pathname, route);
        assert.equal(await page.evaluate(async () => (await import('/src/features/auth/authStore.js')).authStore.isAuthenticated()), true);
        assert.deepEqual(errors, []);
    } finally { await page.close(); }
}

(async () => {
    const browser = await chromium.launch({ channel: 'msedge', headless: true });
    const output = 'docs/agent/screenshots/issue-39';
    fs.mkdirSync(output, { recursive: true });
    const results = [];
    try {
        for (const width of [375, 1279, 1280, 1440]) {
            for (const state of ['guest', 'member', 'auth']) {
                const page = await browser.newPage({ viewport: { width, height: 900 } });
                await page.route('**/api/v1/**', route => route.fulfill({ json: { items: [], hasMore: false } }));
                if (state === 'member') await page.addInitScript(() => {
                    localStorage.setItem('accessToken', 'test-only');
                    localStorage.setItem('currentUser', JSON.stringify({ id: 1, nickname: '검증용 회원' }));
                });
                await page.goto(`${process.env.UI_BASE || 'http://localhost:3388'}${state === 'auth' ? '/login' : '/'}`);
                await page.locator('.navbar').waitFor();
                if (state !== 'auth') await page.locator(state === 'member' ? '#logged-in-view' : '#logged-out-view').waitFor({ state: 'visible' });
                const geometry = await page.locator('.navbar').evaluate(nav => ({
                    width: document.documentElement.scrollWidth,
                    controls: [...nav.querySelectorAll('a, button')].filter(el => el.getClientRects().length).map(el => {
                        const r = el.getBoundingClientRect();
                        return { text: el.textContent.trim() || el.getAttribute('aria-label'), x: r.x, right: r.right, top: r.top, bottom: r.bottom, height: r.height };
                    })
                }));
                assert.equal(geometry.width, width);
                for (const control of geometry.controls) {
                    assert.ok(control.x >= 0 && control.right <= width && control.top >= 0 && control.bottom <= 60, JSON.stringify(control));
                    assert.ok(control.height >= 44, JSON.stringify(control));
                }
                if (state === 'member') {
                    await page.locator('#user-menu-trigger').focus();
                    await page.keyboard.press('Enter');
                    assert.equal(await page.locator('#user-menu-trigger').getAttribute('aria-expanded'), 'true');
                    await page.keyboard.press('Tab');
                    assert.equal(await page.evaluate(() => document.activeElement.textContent), '내 프로필');
                    await page.keyboard.press('Escape');
                    assert.equal(await page.locator('#user-menu-trigger').getAttribute('aria-expanded'), 'false');
                    assert.equal(await page.evaluate(() => document.activeElement.id), 'user-menu-trigger');
                }
                if (state === 'auth') assert.equal(await page.locator('#logged-in-view, #logged-out-view').count(), 0);
                await page.screenshot({ path: `${output}/${state}-${width}.png` });
                results.push({ width, state, ...geometry });
                await page.close();
            }
        }
        for (const width of [375, 1440]) {
            for (const route of ['/', '/ruined', '/post']) {
                await checkLogout(browser, width, route, route !== '/post');
            }
        }
        fs.writeFileSync(`${output}/geometry.json`, JSON.stringify(results, null, 2));
        console.log('PASS: 12 header captures, boundaries, touch height, Enter/Tab/Escape and focus return');
    } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
