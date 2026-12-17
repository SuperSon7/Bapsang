const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const assert = require('node:assert/strict');
const base = process.env.UI_BASE || 'http://localhost:3388';

async function checkFallback(browser, width, failure) {
    const page = await browser.newPage({ viewport: { width, height: 900 } });
    try {
        await page.route('**/src/shared/component/layout.html', route => {
            if (failure === 'network') return route.abort();
            if (failure === 'missing') return route.fulfill({ status: 404 });
            return route.fulfill({ contentType: 'text/html', body: '<div id="layout-header"><header></header></div><div id="layout-footer"><footer></footer></div>' });
        });
        await page.goto(base + '/login');
        const nav = page.getByRole('navigation', { name: '기본 메뉴' });
        await nav.getByText('공통 메뉴를 불러오지 못했어요.').waitFor({ state: 'visible', timeout: 5000 });
        const links = nav.getByRole('link');
        assert.deepEqual(await links.allTextContents(), ['홈', '로그인']);
        for (const [i, path] of ['/', '/login'].entries()) {
            assert.ok(await links.nth(i).isVisible());
            const box = await links.nth(i).boundingBox();
            assert.ok(box.x >= 0 && box.x + box.width <= width && box.y + box.height <= 900);
            assert.equal(await links.nth(i).getAttribute('href'), path);
        }
        await links.first().click();
        await page.waitForURL(base + '/');
        await page.getByRole('navigation', { name: '기본 메뉴' }).getByRole('link', { name: '로그인' }).click();
        await page.waitForURL(base + '/login');
    } finally { await page.close(); }
}

async function checkAuth(browser, local) {
    const page = await browser.newPage();
    try {
        const errors = [];
        page.on('pageerror', error => errors.push(error.message));
        const requests = [];
        page.on('request', request => requests.push(new URL(request.url()).pathname));
        await page.addInitScript(() => localStorage.setItem('accessToken', 'legacy-fixture'));
        await page.route('**/auth/config.js', async route => {
            // A slow config must still finish before either consumer selects its mode.
            await new Promise(resolve => setTimeout(resolve, 100));
            const config = local ? { origin: base, issuer: base + '/realm', clientId: 'fixture' } : null;
            return route.fulfill({ contentType: 'text/javascript', body: 'window.LOCAL_AUTH = ' + JSON.stringify(config) });
        });
        await page.route('**/auth/keycloak.js', route => route.fulfill({
            contentType: 'text/javascript',
            body: 'export default class { async init() { return false; } clearToken() {} }',
        }));
        await page.goto(base + '/login');
        await page.waitForFunction(() => window.lucide);
        const deps = await page.evaluate(async () => {
            const { default: axios } = await import('/assets/lib/axios/axios.min.js');
            return { version: axios.VERSION, globals: ['axios', 'authStore'].filter(key => key in window) };
        });
        assert.deepEqual(deps, { version: '1.13.2', globals: [] });
        assert.equal(requests.filter(path => path === '/assets/lib/axios/axios.min.js').length, 1);
        await page.evaluate(async () => (await import('/src/features/auth/authStore.js')).authStore.ready);
        if (local) {
            await page.getByRole('button', { name: 'Keycloak으로 로그인' }).waitFor();
            assert.equal(await page.evaluate(() => localStorage.getItem('accessToken')), null);
        } else {
            assert.ok(await page.locator('#email').isVisible());
            assert.equal(await page.evaluate(async () => (await import('/src/features/auth/authStore.js')).authStore.getAccessToken()), 'legacy-fixture');
        }
        assert.equal(requests.filter(path => path === '/auth/keycloak.js').length, local ? 1 : 0);
        assert.deepEqual(errors, []);
    } finally { await page.close(); }
}

async function checkPageDependencies(browser) {
    const page = await browser.newPage();
    try {
        const requests = [];
        page.on('request', request => requests.push(new URL(request.url()).pathname));
        for (const path of ['/landing', '/user/other']) {
            requests.length = 0;
            await page.goto(base + path);
            if (path === '/landing') {
                await page.locator('svg.lucide').first().waitFor({ state: 'attached' });
                assert.equal(requests.filter(name => name.endsWith('/lucide-1.94.0.min.js')).length, 1);
            } else {
                assert.equal(await page.getByRole('heading', { name: '공개 프로필' }).isVisible(), true);
                assert.equal(requests.some(name => name.endsWith('.js')), false);
            }
            assert.equal(requests.some(name => ['/auth/config.js', '/api/v1/users/me',
                '/src/shared/component/layout.html'].includes(name)), false);
        }
        await page.goto(base + '/password');
        await page.locator('#current-password').focus();
        await page.locator('#new-password').focus();
        assert.equal(await page.locator('#currentPasswordVerified').textContent(), '현재 비밀번호를 입력해주세요.');
        assert.equal(await page.locator('#update-password-button').isDisabled(), true);
    } finally { await page.close(); }
}

(async () => {
    const browser = await chromium.launch({ channel: 'msedge', headless: true });
    try {
        for (const width of [375, 1440]) {
            for (const failure of ['network', 'missing', 'partial']) await checkFallback(browser, width, failure);
        }
        await checkPageDependencies(browser);
        for (const local of [false, true]) await checkAuth(browser, local);
        console.log('PASS: 6 visible layout fallbacks with working links and both auth modes after delayed config');
    } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
