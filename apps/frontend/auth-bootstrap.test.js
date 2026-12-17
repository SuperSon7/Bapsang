const browserModules = require('./test/browser-modules.cjs');
let normalizeApiError, loginReasonForError;
beforeAll(async () => {
    ({ normalizeApiError, loginReasonForError } = await browserModules({})('/src/core/api/apiError.js'));
});
const fs = require('fs');
const vm = require('vm');
const source = name => fs.readFileSync(`public/src/features/auth/${name}.js`, 'utf8');

function bootstrap({ path = '/user/me', status = 200, code, enabled = true } = {}) {
    const values = new Map([['accessToken', 'obsolete'], ['currentUser', '{}']]);
    const storage = { removeItem: k => values.delete(k), getItem: jest.fn(k => values.get(k)), setItem: (k,v) => values.set(k,v) };
    const location = { origin: 'http://localhost:3000', pathname: path, search: '', replace: jest.fn(), reload: jest.fn() };
    const session = { ready: Promise.resolve(true), getAccessToken: () => 'memory-access', clear: jest.fn(), isLoggingOut: () => false };
    const user = { id: 'local-id', nickname: 'SyntheticA' };
    const listeners = {};
    const window = { LOCAL_AUTH: enabled ? { origin: location.origin, issuer: 'http://localhost:18080/realms/bapsang-local' } : null,
        authStore: { setUser: jest.fn(), clearAuth: jest.fn() }, addEventListener: (event, listener) => { listeners[event] = listener; } };
    const fetch = jest.fn().mockResolvedValue({ ok: status === 200, status, json: async () => status === 200 ? user : { code } });
    const script = source('authSession').replace(/^import .*;\r?\n/gm, '').replace(/export /g, '')
        .replace("import('/auth/keycloak.js')", 'Promise.resolve({default: KeycloakMock})');
    const context = { normalizeApiError, loginReasonForError, window, location, localStorage: storage, sessionStorage: storage, URLSearchParams,
        fetch, KeycloakMock: function() {}, createKeycloakSession: () => session };
    const module = vm.runInNewContext(`${script}\n({authReady,goToLogin,isAuthenticated});`, context);
    return { ...module, window, location, values, storage, session, fetch, listeners, user };
}

test('new documents restore identity before authenticated page consumers run; no persisted tokens', async () => {
    const f = bootstrap();
    expect(await f.authReady).toBe(true);
    expect(f.window.authStore.setUser).toHaveBeenCalledWith(f.user);
    expect(f.fetch).toHaveBeenCalledWith('/api/v1/users/me', expect.objectContaining({ credentials: 'omit' }));
    expect(f.values.size).toBe(0);
});

test('unlinked callback retains T004 reason even when another guard also redirects', async () => {
    const f = bootstrap({ path: '/auth/callback', status: 401, code: 'T004' });
    expect(await f.authReady).toBe(false);
    f.goToLogin();
    expect(f.location.replace).toHaveBeenCalledTimes(1);
    expect(f.location.replace.mock.calls[0][0]).toContain('reason=unlinked');
    expect(f.window.authStore.setUser).not.toHaveBeenCalled();
});

test('BFCache restore reloads instead of reusing tokens after a logout elsewhere', async () => {
    const f = bootstrap();
    await f.authReady;
    f.listeners.pagehide();
    f.listeners.pageshow({ persisted: true });
    expect(f.session.clear).toHaveBeenCalled();
    expect(f.location.reload).toHaveBeenCalled();
});

test('flag off leaves legacy storage and bootstrap behavior intact', async () => {
    const f = bootstrap({ enabled: false });
    expect(await f.authReady).toBe(false);
    expect(f.fetch).not.toHaveBeenCalled();
    expect(f.values.get('accessToken')).toBe('obsolete');
});

test('a failed request cannot replace an in-progress RP logout navigation', async () => {
    const f = bootstrap();
    await f.authReady;
    f.session.isLoggingOut = () => true;
    f.goToLogin();
    expect(f.location.replace).not.toHaveBeenCalled();
});

test('local authStore keeps user data in memory and refuses legacy token writes', async () => {
    const storage = { getItem: jest.fn(), setItem: jest.fn(), removeItem: jest.fn() };
    const module = { authReady: Promise.resolve(), authSession: { getAccessToken: () => 'memory', clear: jest.fn() } };
    const window = { LOCAL_AUTH: {} };
    const script = source('authStore').replace("import('/src/features/auth/authSession.js')", 'Promise.resolve(module)');
    vm.runInNewContext(script, { window, module, location: { pathname: '/index' }, localStorage: storage, console });
    await window.authStore.ready;
    window.authStore.setUser({ id: 'synthetic' });
    expect(window.authStore.getUserId()).toBe('synthetic');
    expect(() => window.authStore.setAccessToken('never-persist')).toThrow();
    expect(window.authStore.getAccessToken()).toBe('memory');
    expect(storage.setItem).not.toHaveBeenCalled();
    expect(storage.getItem).not.toHaveBeenCalled();
});

test.each([false, true])('edit page preserves the local authentication redirect (authenticated=%s)', async authenticated => {
    const entry = '/src/features/posts/pages/edit/update-post';
    const { document } = require('linkedom').parseHTML(fs.readFileSync('public' + entry + '.html', 'utf8'));
    const getPost = jest.fn().mockRejectedValue({ response: { status: 401 } });
    const alert = jest.fn();
    const window = { LOCAL_AUTH: {}, location: { pathname: '/post/7/edit', href: '/login?reason=session' },
        authStore: { ready: Promise.resolve() } };
    const load = browserModules({ window, document, alert, console }, {
        '/src/features/auth/authSession.js': { isAuthenticated: () => authenticated },
        '/src/features/posts/api/postApi.js': { getPost, updatePost: jest.fn() },
        '/src/shared/utils/uploadImage.js': { imageValidationError: jest.fn(), uploadImage: jest.fn() },
    });
    await load(entry + '.js');
    document.dispatchEvent(new document.defaultView.Event('DOMContentLoaded'));
    await new Promise(resolve => setImmediate(resolve));
    expect(document.querySelector('#update-btn').disabled).toBe(true);
    expect(document.querySelector('.editor-status').textContent).toBe('');
    expect(alert).not.toHaveBeenCalled();
    expect(window.location.href).toBe('/login?reason=session');
    expect(getPost).toHaveBeenCalledTimes(authenticated ? 1 : 0);
});

test.each(['/post/', '/post/123/edit/', '/user/me/'])('local protected route %s waits for restoration and redirects if absent', async pathname => {
    const module = { authReady: Promise.resolve(false), isAuthenticated: () => false, authSession: { getAccessToken: () => null }, goToLogin: jest.fn() };
    const window = { LOCAL_AUTH: {} };
    const script = source('authStore').replace("import('/src/features/auth/authSession.js')", 'Promise.resolve(module)');
    vm.runInNewContext(script, { window, module, location: { pathname }, console });
    await window.authStore.ready;
    expect(module.goToLogin).toHaveBeenCalledTimes(1);
});

test.each([[401, 'E401-1', 'session'], [503, null, 'unavailable']])(
    'profile restoration keeps its login reason on HTTP %i', async (status, code, reason) => {
        const f = bootstrap({ status, code });
        await expect(f.authReady).resolves.toBe(false);
        expect(f.location.replace.mock.calls[0][0]).toContain('reason=' + reason);
    }
);

test('legacy authentication follows the token even before the profile is cached', async () => {
    const f = bootstrap({ enabled: false });
    await f.authReady;
    f.values.delete('currentUser');
    expect(f.isAuthenticated()).toBe(true);
    f.values.delete('accessToken');
    expect(f.isAuthenticated()).toBe(false);
});

test('Keycloak authentication follows only the live adapter even with stale legacy storage', async () => {
    const f = bootstrap();
    await f.authReady;
    expect(f.isAuthenticated()).toBe(true);
    f.values.set('accessToken', 'stale-fixture');
    f.session.getAccessToken = () => null;
    expect(f.isAuthenticated()).toBe(false);
    expect(f.storage.getItem).not.toHaveBeenCalled();
});
