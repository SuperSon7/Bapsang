const fs = require('fs');
const vm = require('vm');
const source = name => fs.readFileSync(`public/src/features/auth/${name}.js`, 'utf8');

function bootstrap({ path = '/user/me', status = 200, code, enabled = true } = {}) {
    const values = new Map([['accessToken', 'obsolete'], ['currentUser', '{}']]);
    const storage = { removeItem: k => values.delete(k), getItem: k => values.get(k), setItem: (k,v) => values.set(k,v) };
    const location = { origin: 'http://localhost:3000', pathname: path, search: '', replace: jest.fn(), reload: jest.fn() };
    const session = { ready: Promise.resolve(true), getAccessToken: () => 'memory-access', clear: jest.fn() };
    const user = { id: 'local-id', nickname: 'SyntheticA' };
    const listeners = {};
    const window = { LOCAL_AUTH: enabled ? { origin: location.origin, issuer: 'http://localhost:18080/realms/bapsang-local' } : null,
        authStore: { setUser: jest.fn(), clearAuth: jest.fn() }, addEventListener: (event, listener) => { listeners[event] = listener; } };
    const fetch = jest.fn().mockResolvedValue({ ok: status === 200, status, json: async () => status === 200 ? user : { code } });
    const script = source('authSession').replace(/^import .*;\r?\n/gm, '').replace(/export /g, '')
        .replace("import('/auth/keycloak.js')", 'Promise.resolve({default: KeycloakMock})');
    const context = { window, location, localStorage: storage, sessionStorage: storage, URLSearchParams,
        fetch, KeycloakMock: function() {}, createKeycloakSession: () => session };
    const module = vm.runInNewContext(`${script}\n({authReady,goToLogin});`, context);
    return { ...module, window, location, values, session, fetch, listeners, user };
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
