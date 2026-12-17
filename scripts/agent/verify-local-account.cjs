// Requires a disposable Keycloak realm and an account-enabled synthetic user.
// KEYCLOAK_TEST_CREDENTIALS points to untracked JSON { username, password }.
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const credentials = JSON.parse(fs.readFileSync(process.env.KEYCLOAK_TEST_CREDENTIALS, 'utf8').replace(/^\uFEFF/, ''));
const base = process.env.UI_BASE || 'http://localhost:3394';
(async () => {
    const browser = await chromium.launch({ channel: 'msedge', headless: true });
    const signIn = async page => {
        await page.locator('#username').waitFor();
        await page.locator('#username').fill(credentials.username);
        await page.locator('#password').fill(credentials.password);
        await page.locator('#kc-login').click();
    };
    const fixtureApi = async page => {
        await page.route('**/api/v1/users/me', route => route.fulfill({ json: { id: 'synthetic', nickname: 'Synthetic A' } }));
        await page.route('**/api/v1/posts?*', route => route.fulfill({ json: { items: [], hasMore: false } }));
    };
    try {
        const account = await browser.newPage();
        await fixtureApi(account);
        await account.goto(`${base}/password`);
        await signIn(account);
        const returnLink = account.locator(`a[href="${base}/auth/callback"]`);
        await returnLink.waitFor();
        await returnLink.click();
        await account.waitForURL(`${base}/index`);
        await account.waitForFunction(async () => (await import('/src/features/auth/authStore.js')).authStore.isAuthenticated());
        await account.close();

        const draft = await browser.newPage();
        await fixtureApi(draft);
        let writes = 0;
        await draft.route('**/api/v1/posts/1', route => route.fulfill({ json: {
            postId: '1', title: 'Draft verification', author: { nickname: 'Synthetic A' },
            createdAt: '2026-12-01T12:00:00', contentDetail: { content: 'Browser fixture' },
            stats: { likeCount: 0, viewCount: 0, commentCount: 0, isLiked: false }
        } }));
        await draft.route('**/api/v1/posts/1/comments*', route => {
            if (route.request().method() !== 'GET') writes++;
            return route.fulfill({ json: { items: [], hasMore: false } });
        });
        await draft.goto(`${base}/post/1?sort=old`);
        await draft.locator('#comment-input').fill('Keep this draft after real login');
        await draft.locator('#comment-submit-btn').focus();
        await draft.locator('#comment-submit-btn').click();
        await draft.locator('.login-prompt [data-login]').click();
        await draft.locator('#login-button').click();
        await signIn(draft);
        await draft.waitForURL(`${base}/post/1?sort=old`);
        await draft.waitForFunction(() => document.getElementById('comment-input')?.value === 'Keep this draft after real login');
        assert.equal(writes, 0);
        assert.equal(await draft.evaluate(() => sessionStorage.getItem('bapsang-comment-draft:1')), null);
        await draft.reload();
        await draft.locator('#post-container').waitFor({ state: 'visible' });
        assert.equal(await draft.locator('#comment-input').inputValue(), '');
        await draft.close();
        console.log('PASS: real Keycloak login / console / allowlisted callback / app; real login restores draft and query once without submitting');
    } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
