// Exercise real page modules with synthetic API and SSO responses.
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const assert = require('node:assert/strict');
const base = process.env.UI_BASE || 'http://localhost:3388';
const user = { id: 'sample', nickname: '검증용 회원', email: 'member@example.invalid' };
const adapter = `export default class {
    async init() {
        if (document.cookie.includes('fixture_sso=yes')) this.token = 'adapter-only';
        return Boolean(this.token);
    }
    login({ redirectUri }) { document.cookie = 'fixture_sso=yes; path=/'; location.assign(redirectUri); }
    clearToken() { this.token = null; }
    createLogoutUrl() { return location.origin + '/fixture-logout'; }
}`;

async function check(browser, local) {
    const page = await browser.newPage();
    const errors = [];
    let profiles = 0, logouts = 0;
    page.on('pageerror', error => errors.push(error.message));
    try {
        if (local) {
            await page.route('**/auth/config.js', route => route.fulfill({ contentType: 'text/javascript',
                body: 'window.LOCAL_AUTH = ' + JSON.stringify({ origin: base, clientId: 'fixture', issuer: base + '/realm' }) }));
            await page.route('**/auth/keycloak.js', route => route.fulfill({ contentType: 'text/javascript', body: adapter }));
            await page.route('**/auth/callback', async route => route.fulfill({ response: await route.fetch({ url: base + '/login' }) }));
            await page.route('**/fixture-logout', route => {
                assert.equal(route.request().method(), 'POST');
                logouts++;
                return route.fulfill({ status: 303, headers: { location: '/login', 'set-cookie': 'fixture_sso=; Max-Age=0; Path=/' } });
            });
        }
        await page.route('**/api/v1/**', route => {
            const path = new URL(route.request().url()).pathname;
            if (path.endsWith('/users/me')) {
                profiles++;
                return route.fulfill({ json: user });
            }
            if (path.endsWith('/auth/tokens')) return route.fulfill({ json: user, headers: { authorization: 'Bearer legacy-fixture' } });
            if (path.endsWith('/auth/logout')) logouts++;
            return route.fulfill({ json: { items: [], hasMore: false } });
        });
        await page.goto(base + '/');
        await page.locator('.create-post-btn').click();
        await page.locator('.login-prompt [data-login]').click();
        await page.waitForURL('**/login?redirect=*');
        if (!local) {
            await page.locator('#email').fill(user.email);
            await page.locator('#password').fill('synthetic-password');
        }
        await page.locator('#login-button').click();
        await page.waitForURL(base + '/post');
        await page.locator('#logged-in-view').waitFor();
        assert.equal(profiles, local ? 2 : 1); // Callback and destination each restore one document.
        await page.reload();
        await page.locator('#logged-in-view').waitFor();
        assert.equal(profiles, local ? 3 : 1);
        if (!local) await page.evaluate(() => localStorage.removeItem('currentUser'));
        await page.goto(base + '/user/me');
        await page.waitForFunction(nickname => document.querySelector('#nickname')?.value === nickname, user.nickname);
        assert.equal(profiles, local ? 4 : 2);
        const keys = await page.evaluate(() => [Object.keys(localStorage), Object.keys(sessionStorage)]);
        if (local) assert.deepEqual(keys, [[], []]);
        else assert.ok(keys[0].includes('accessToken') && keys[0].includes('currentUser'));
        await page.locator('#user-menu-trigger').click();
        await page.locator('#logout-button').click();
        await page.locator('.confirm-btn-confirm').click();
        await page.waitForURL(base + '/login');
        assert.equal(logouts, 1);
        assert.equal(await page.evaluate(() => localStorage.getItem('accessToken')), null);
        await page.goto(base + '/');
        await page.locator('.create-post-btn').click();
        await page.locator('.login-prompt[open]').waitFor();
        assert.deepEqual(errors, []);
    } finally { await page.close(); }
}

(async () => {
    const browser = await chromium.launch({ channel: 'msedge', headless: true });
    try {
        for (const local of [false, true]) await check(browser, local);
        console.log('PASS: both modes login, return, reload, one profile restore per document, logout and guest write guard');
    } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
