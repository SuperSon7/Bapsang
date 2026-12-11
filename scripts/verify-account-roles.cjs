// Disposable realm only. Credentials are supplied in untracked JSON, never logged.
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const root = path.resolve(__dirname, '..');
const host = process.env.KEYCLOAK_TEST_ORIGIN || 'http://localhost:18098';
const app = process.env.UI_BASE || 'http://localhost:3398';
const realmName = 'bapsang-local';
const issuer = `${host}/realms/${realmName}`;
const credentials = JSON.parse(fs.readFileSync(process.env.KEYCLOAK_TEST_CREDENTIALS, 'utf8').replace(/^\uFEFF/, ''));
const output = path.join(root, 'docs/agent/screenshots/issue-59');

(async () => {
    for (let attempt = 0; ; attempt++) {
        const ready = await fetch(`${issuer}/.well-known/openid-configuration`).then(response => response.ok).catch(() => false);
        if (ready) break;
        assert.ok(attempt < 29, 'disposable Keycloak realm did not become ready');
        await new Promise(resolve => setTimeout(resolve, 500));
    }
    const adminLogin = await fetch(`${host}/realms/master/protocol/openid-connect/token`, {
        method: 'POST', body: new URLSearchParams({ client_id: 'admin-cli', grant_type: 'password',
            username: 'fixture-admin', password: credentials.adminPassword })
    });
    assert.equal(adminLogin.status, 200);
    const adminToken = (await adminLogin.json()).access_token;
    const admin = async (url, method = 'GET', body) => {
        const response = await fetch(`${host}/admin/${url}`, { method,
            headers: { Authorization: `Bearer ${adminToken}`, 'Content-Type': 'application/json' },
            ...(body ? { body: JSON.stringify(body) } : {}) });
        assert.ok(response.ok, `admin fixture operation ${method} ${url}: ${response.status}`);
        return response.status === 204 || method === 'POST' ? null : response.json();
    };
    const base = `realms/${realmName}`;
    const users = await admin(`${base}/users`);
    assert.equal(users.length, 2);
    const baseline = JSON.parse(execFileSync('git', ['show', '30fbec2:infra/keycloak/bapsang-local-realm.json'], { cwd: root, encoding: 'utf8' })
        .replaceAll('${BAPSANG_FRONTEND_ORIGIN}', app).replaceAll('${KEYCLOAK_SMOKE_PORT}', '18099'));
    baseline.realm = `bapsang-baseline-${Date.now()}`;
    // Keycloak user IDs are globally unique, including across comparison realms.
    for (const user of baseline.users) delete user.id;
    await admin('realms', 'POST', baseline);
    const defaults = async name => (await admin(`realms/${name}/roles/default-roles-${name}/composites`)).map(role => role.name).sort();
    assert.deepEqual(await defaults(realmName), await defaults(baseline.realm));
    const baselineUsers = await admin(`realms/${baseline.realm}/users`);
    for (const user of baselineUsers) {
        assert.deepEqual(await admin(`realms/${baseline.realm}/users/${user.id}/role-mappings`), {});
    }
    for (const user of users) {
        const mapping = await admin(`${base}/users/${user.id}/role-mappings`);
        assert.deepEqual(Object.keys(mapping.clientMappings), ['account']);
        assert.deepEqual(mapping.clientMappings.account.mappings.map(role => role.name), ['manage-account']);
        assert.equal(mapping.realmMappings, undefined);
        const login = credentials.users.find(item => item.username === user.username);
        assert.ok(login, 'only supplied synthetic users may be initialized');
        await admin(`${base}/users/${user.id}/reset-password`, 'PUT', { type: 'password', value: login.password, temporary: false });
    }
    for (const grant_type of ['password', 'client_credentials']) {
        const denied = await fetch(`${issuer}/protocol/openid-connect/token`, { method: 'POST', body: new URLSearchParams({
            client_id: 'bapsang-local-web', grant_type, username: credentials.users[0].username, password: credentials.users[0].password
        }) });
        assert.ok([400, 401].includes(denied.status), `${grant_type} must remain disabled`);
    }
    const wrongRedirect = new URL(`${issuer}/protocol/openid-connect/auth`);
    wrongRedirect.search = new URLSearchParams({ client_id: 'bapsang-local-web', response_type: 'code', scope: 'openid',
        redirect_uri: `${app}/index`, code_challenge_method: 'S256', code_challenge: 'A'.repeat(43) });
    assert.equal((await fetch(wrongRedirect)).status, 400);
    wrongRedirect.searchParams.set('redirect_uri', `${app}/auth/callback`);
    wrongRedirect.searchParams.delete('code_challenge');
    wrongRedirect.searchParams.delete('code_challenge_method');
    const missingPkce = await fetch(wrongRedirect, { redirect: 'manual' });
    assert.equal(missingPkce.status, 302);
    const rejectedCallback = new URL(missingPkce.headers.get('location'));
    assert.equal(rejectedCallback.searchParams.get('error'), 'invalid_request');
    assert.match(rejectedCallback.searchParams.get('error_description'), /code_challenge/);

    fs.mkdirSync(output, { recursive: true });
    const browser = await chromium.launch({ channel: 'msedge', headless: true });
    const results = [];
    try {
        for (const user of users) {
            const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
            const tokens = new Map();
            page.on('response', async response => {
                if (response.url() !== `${issuer}/protocol/openid-connect/token` || response.status() !== 200) return;
                const data = await response.json();
                const claims = JSON.parse(Buffer.from(data.access_token.split('.')[1], 'base64url'));
                tokens.set(claims.azp, { token: data.access_token, claims });
            });
            // Authentication and console use real Keycloak; only Bapsang API is a fixture.
            await page.route('**/api/v1/users/me', route => route.fulfill({ json: { id: user.id, nickname: user.username } }));
            await page.route('**/api/v1/posts?*', route => route.fulfill({ json: { items: [], hasMore: false } }));
            await page.goto(`${app}/password`);
            await page.locator('#username').waitFor();
            const login = credentials.users.find(item => item.username === user.username);
            await page.locator('#username').fill(login.username);
            await page.locator('#password').fill(login.password);
            await page.locator('#kc-login').click();
            const back = page.locator(`a[href="${app}/auth/callback"]`);
            await back.waitFor();
            await page.getByRole('heading', { name: 'Personal info', exact: true }).waitFor();
            const accountSession = tokens.get('account-console');
            assert.ok(accountSession);
            assert.equal(accountSession.claims.sub, user.id);
            assert.deepEqual(accountSession.claims.resource_access.account.roles.sort(), ['manage-account', 'manage-account-links']);
            assert.equal(accountSession.claims.resource_access['realm-management'], undefined);
            const authorization = { Authorization: `Bearer ${accountSession.token}`, Accept: 'application/json' };
            const ownProfile = await fetch(`${issuer}/account/`, { headers: authorization });
            assert.equal(ownProfile.status, 200);
            assert.equal((await ownProfile.json()).id, user.id);
            const other = users.find(candidate => candidate.id !== user.id);
            const otherUserAdmin = (await fetch(`${host}/admin/${base}/users/${other.id}`, { headers: authorization })).status;
            const masterAdmin = (await fetch(`${host}/admin/realms/master/users`, { headers: authorization })).status;
            assert.ok([401, 403].includes(otherUserAdmin));
            assert.ok([401, 403].includes(masterAdmin));
            await page.screenshot({ path: path.join(output, `${user.username}-console.png`) });
            await back.click();
            await page.waitForURL(`${app}/index`);
            await page.waitForFunction(() => window.authStore?.isAuthenticated());
            const appSession = tokens.get('bapsang-local-web');
            assert.ok(appSession);
            assert.equal(appSession.claims.sub, user.id);
            assert.deepEqual([appSession.claims.aud].flat(), ['bapsang-api']);
            assert.equal(appSession.claims.resource_access, undefined);
            assert.equal(appSession.claims.exp - appSession.claims.iat, 300);
            await page.screenshot({ path: path.join(output, `${user.username}-returned.png`) });
            results.push({ user: user.username, ownAccount: 200, otherUserAdmin, masterAdmin,
                accountRoles: accountSession.claims.resource_access.account.roles, appAudience: appSession.claims.aud, returned: true });
            await page.close();
        }
    } finally { await browser.close(); }
    fs.writeFileSync(path.join(output, 'checks.json'), JSON.stringify({ defaultsUnchanged: true, baselineMappingsEmpty: true,
        directAndServiceGrantsBlocked: true, nonAllowlistedRedirectBlocked: true, missingPkceBlocked: true, users: results }, null, 2));
    console.log('PASS: fresh-import A/B console and app return; own-account only, unchanged global defaults/app audience, forbidden admin and grants');
})().catch(error => { console.error(error); process.exitCode = 1; });
