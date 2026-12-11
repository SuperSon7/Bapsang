const fs = require('fs');
const vm = require('vm');
const source = fs.readFileSync('public/src/features/auth/keycloakSession.js', 'utf8').replace('export function', 'function');
const createSession = vm.runInNewContext(`${source}\ncreateKeycloakSession`, { URL });

function fixture(pathname = '/user/me') {
    const storage = new Map();
    const submitted = [];
    const browser = {
        location: { pathname, origin: 'http://localhost:3000' },
        sessionStorage: { setItem: (k, v) => storage.set(k, v), getItem: k => storage.get(k), removeItem: k => storage.delete(k) },
        document: {
            body: { appendChild: jest.fn() },
            createElement: tag => tag === 'input' ? {} : {
                children: [], appendChild(input) { this.children.push(input); },
                submit() { submitted.push(Object.fromEntries(this.children.map(i => [i.name, i.value]))); }, remove: jest.fn(),
            },
        },
    };
    const adapter = {
        token: 'old-access', idToken: 'id-only-memory', refreshToken: 'refresh-only-memory',
        init: jest.fn().mockResolvedValue(true), login: jest.fn(),
        updateToken: jest.fn().mockImplementation(async () => { adapter.token = 'new-access'; }),
        clearToken: jest.fn().mockImplementation(() => { adapter.token = adapter.idToken = adapter.refreshToken = undefined; }),
        createLogoutUrl: jest.fn().mockReturnValue('http://localhost:18080/logout'),
    };
    const session = createSession(adapter, { origin: browser.location.origin, clientId: 'bapsang-local-web' }, browser);
    return { session, adapter, storage, submitted };
}

test('MPA restore uses Code + S256 silent SSO with exact callback; login never auto-restores', async () => {
    const { session, adapter } = fixture();
    await session.ready;
    expect(adapter.init).toHaveBeenCalledWith(expect.objectContaining({
        flow: 'standard', pkceMethod: 'S256', onLoad: 'check-sso',
        redirectUri: 'http://localhost:3000/auth/callback',
        silentCheckSsoRedirectUri: 'http://localhost:3000/auth/silent-check-sso.html', silentCheckSsoFallback: false,
    }));
    expect(fixture('/login').adapter.init.mock.calls[0][0].onLoad).toBeUndefined();
});

test('concurrent and late expired responses share one refresh; no tokens reach storage', async () => {
    const { session, adapter, storage } = fixture();
    await Promise.all([session.refresh('old-access'), session.refresh('old-access')]);
    expect(await session.refresh('old-access')).toBe('new-access');
    expect(adapter.updateToken).toHaveBeenCalledTimes(1);
    expect(storage.size).toBe(0);
});

test('refresh failure clears all tokens', async () => {
    const { session, adapter } = fixture();
    adapter.updateToken.mockRejectedValue(new Error('private response'));
    await expect(session.refresh()).rejects.toThrow('Session refresh failed');
    expect([adapter.token, adapter.idToken, adapter.refreshToken]).toEqual([undefined, undefined, undefined]);
});

test('generic OIDC adapter reaches the configured account console without unsupported accountManagement', () => {
    const { execFileSync } = require('node:child_process');
    const script = `
        import Keycloak from 'keycloak-js';
        import fs from 'node:fs';
        import assert from 'node:assert/strict';
        globalThis.isSecureContext = true;
        const config = { issuer: 'http://localhost:18080/realms/bapsang-local', origin: 'http://localhost:3000', clientId: 'bapsang-local-web' };
        const adapter = new Keycloak({ oidcProvider: config.issuer, clientId: config.clientId });
        assert.throws(() => adapter.createAccountUrl(), /generic OIDC/);
        adapter.init = async () => true;
        const source = fs.readFileSync('public/src/features/auth/keycloakSession.js', 'utf8');
        const { createKeycloakSession } = await import('data:text/javascript;base64,' + Buffer.from(source).toString('base64'));
        let destination;
        const browser = { location: { pathname: '/password', origin: config.origin, assign: url => { destination = new URL(url); } } };
        await createKeycloakSession(adapter, config, browser).account();
        assert.equal(destination.origin + destination.pathname, config.issuer + '/account');
        assert.equal(destination.searchParams.get('referrer'), config.clientId);
        assert.equal(destination.searchParams.get('referrer_uri'), config.origin + '/auth/callback');
    `;
    expect(() => execFileSync(process.execPath, ['--input-type=module', '-e', script], { stdio: 'pipe' })).not.toThrow();
});

test('logout POST sends ID hint and exact return URI, clears memory, rejects in-flight refresh', async () => {
    const { session, adapter, submitted, storage } = fixture();
    let finish;
    adapter.updateToken.mockImplementation(() => new Promise(resolve => { finish = resolve; }));
    const pending = session.refresh();
    await session.ready;
    await Promise.resolve();
    await session.logout();
    expect(session.isLoggingOut()).toBe(true);
    adapter.token = 'late-access';
    finish();
    await expect(pending).rejects.toThrow('Session refresh failed');
    expect(session.getAccessToken()).toBeNull();
    expect(adapter.token).toBeUndefined();
    expect(submitted).toEqual([{ id_token_hint: 'id-only-memory', client_id: 'bapsang-local-web',
        post_logout_redirect_uri: 'http://localhost:3000/login' }]);
    expect(storage.size).toBe(0);
});

test.each(['https://evil.invalid/', '//evil.invalid/', '/auth/callback', '/login'])('rejects external/recursive return target %s', async path => {
    const { session, storage } = fixture();
    await session.login(path);
    expect(session.returnPath()).toBe('/index');
    expect(storage.size).toBe(0);
});

test('preserves an own-edit destination across the callback without storing tokens', async () => {
    const { session, storage } = fixture();
    await session.login('/post/123/edit');
    expect([...storage.values()]).toEqual(['/post/123/edit']);
    expect(session.returnPath()).toBe('/post/123/edit');
});

test('return targets stay local when consumed as a browser navigation URL', async () => {
    const origin = 'http://localhost:3000';
    const allowed = ['/index', '/post/123?sort=new&page=2', '/post/123/edit?draft=1', '/user/me'];
    for (const path of allowed) {
        const { session, storage } = fixture();
        await session.login(origin + path);
        expect(session.returnPath()).toBe(path);
        expect(storage.size).toBe(0);
    }
    // A local URL's pathname must still satisfy the final navigation invariant.
    for (const path of ['//index', '/login/', '/auth/callback']) {
        const { session, storage } = fixture();
        storage.set('bapsang-return-to', origin + path);
        const destination = session.returnPath();
        expect(destination).toBe('/index');
        expect(new URL(destination, origin).origin).toBe(origin);
        expect(storage.size).toBe(0);
    }
});

test('invalid stored return URL falls back without interrupting login', () => {
    const { session, storage } = fixture();
    storage.set('bapsang-return-to', 'http://');
    expect(session.returnPath()).toBe('/index');
    expect(storage.size).toBe(0);
});
