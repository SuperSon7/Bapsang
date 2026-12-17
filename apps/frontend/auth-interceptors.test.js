const browserModules = require('./test/browser-modules.cjs');
let redirectToLogin, genericApiErrorMessage, normalizeApiError, loginReasonForError;
beforeAll(async () => {
    ({ genericApiErrorMessage, normalizeApiError, loginReasonForError } = await browserModules({})('/src/core/api/apiError.js'));
    ({ redirectToLogin } = await browserModules({ URL })('/src/features/auth/returnPath.js'));
});
const fs = require('fs');
const vm = require('vm');
const source = name => fs.readFileSync(`public/src/core/api/${name}.js`, 'utf8')
    .replace(/^import .*;\r?\n/gm, '').replace(/export /g, '');

function fixture(local = false, baseURL = '/api/v1', keycloakAudience = 'bapsang-api') {
    let request, success, failure;
    const values = new Map([['accessToken', 'legacy-access']]);
    const storage = { getItem: k => values.get(k), setItem: (k, v) => values.set(k, v), removeItem: k => values.delete(k) };
    const client = jest.fn().mockResolvedValue({ ok: true });
    client.defaults = { baseURL };
    client.interceptors = { request: { use: f => { request = f; } }, response: { use: (s, f) => { success = s; failure = f; } } };
    const session = { getAccessToken: () => 'memory-access', refresh: jest.fn().mockResolvedValue('new-access') };
    const goToLogin = jest.fn();
    const axios = { post: jest.fn().mockResolvedValue({ headers: { authorization: 'Bearer new-access' } }) };
    const window = { location: { pathname: '/user/me', href: '/user/me', origin: 'http://localhost:3000' } };
    const context = { genericApiErrorMessage, normalizeApiError, loginReasonForError, redirectToLogin, localAuthEnabled: local, authSession: session, authReady: Promise.resolve(), goToLogin,
        localStorage: storage, window, axios, console: { log() {}, warn() {}, error() {} } };
    vm.runInNewContext(`${source('keycloakInterceptors')}\n${source('interceptors')}\nsetupInterceptors(client, { keycloakAudience });`, { ...context, client, keycloakAudience, URL });
    const expired = () => {
        const config = { baseURL, url: '/users/me', headers: { Authorization: 'Bearer memory-access' } };
        return { config: local ? config : request(config), response: { status: 401, data: { code: 'T002' } } };
    };
    return { request: config => request({ baseURL, ...config }), success, failure, expired, client, session, goToLogin, axios, window, values };
}

describe('legacy refresh with the Keycloak flag disabled', () => {
    test('adds stored bearer; refresh retries with new stored access', async () => {
        const f = fixture();
        expect(f.request({ headers: {} }).headers.Authorization).toBe('Bearer legacy-access');
        await expect(f.failure(f.expired())).resolves.toEqual({ ok: true });
        expect(f.axios.post).toHaveBeenCalledTimes(1);
        expect(f.values.get('accessToken')).toBe('new-access');
    });
    test('concurrent expiry performs one refresh and retries every request', async () => {
        const f = fixture();
        await Promise.all([f.failure(f.expired()), f.failure(f.expired()), f.failure(f.expired())]);
        expect(f.axios.post).toHaveBeenCalledTimes(1);
        expect(f.client).toHaveBeenCalledTimes(3);
    });
    test.each([401, 403, 500])('refresh failure %i clears token and sends to login', async status => {
        const f = fixture();
        f.axios.post.mockRejectedValue({ response: { status } });
        await expect(f.failure(f.expired())).rejects.toBeDefined();
        expect(f.values.has('accessToken')).toBe(false);
        expect(f.window.location.href).toBe('/login?redirect=%2Fuser%2Fme');
    });
    test('ownership 401 retains legacy forced logout', async () => {
        const f = fixture(), error = f.expired();
        error.response.data.code = 'E401-1';
        await expect(f.failure(error)).rejects.toBe(error);
        expect(f.window.location.href).toBe('/login?redirect=%2Fuser%2Fme');
        expect(f.axios.post).not.toHaveBeenCalled();
    });
});

describe('configured request destinations and audience boundaries', () => {
    test.each([false, true])('preserves API and image routes/queries (local=%s)', async local => {
        const axios = require('axios');
        for (const baseURL of ['/api/v1', 'https://image.vanicommu.click']) {
            const f = fixture(local, baseURL, baseURL === '/api/v1' ? 'bapsang-api' : null);
            const request = await f.request({ url: '/uploads/presign?category=POST_IMAGE', headers: {} });
            expect(axios.getUri(request)).toBe(baseURL + '/uploads/presign?category=POST_IMAGE');
            expect(request.headers.Authorization).toBe(local && baseURL !== '/api/v1' ? undefined
                : `Bearer ${local ? 'memory-access' : 'legacy-access'}`);
        }
    });
    test('image requests remove inherited bearer headers and never refresh or redirect the app', async () => {
        const f = fixture(true, 'https://image.vanicommu.click', null);
        const request = await f.request({ url: '/uploads/presign/temp', headers: { aUtHoRiZaTiOn: 'Bearer inherited' } });
        expect(Object.keys(request.headers).some(key => key.toLowerCase() === 'authorization')).toBe(false);
        expect(request.withCredentials).toBe(false);
        for (const code of ['T002', 'T004', 'E401-1']) {
            const error = f.expired(); error.response.data.code = code;
            const safe = await f.failure(error).catch(e => e);
            expect(safe.response.status).toBe(401);
            expect(safe.config).toBeUndefined();
        }
        expect(f.session.refresh).not.toHaveBeenCalled();
        expect(f.client).not.toHaveBeenCalled();
        expect(f.goToLogin).not.toHaveBeenCalled();
    });
    test('only the explicitly configured first-party audience receives a memory token', async () => {
        const noAudience = fixture(true, '/api/v1', null);
        expect((await noAudience.request({ url: '/users/me', headers: {} })).headers.Authorization).toBeUndefined();
        const api = fixture(true);
        await expect(api.request({ baseURL: 'https://other.invalid', url: '/users/me' })).rejects.toThrow();
        await expect(api.request({ url: '../index', headers: {} })).rejects.toThrow();
        expect((await api.request({ url: '/users/me?view=profile', headers: {} })).baseURL).toBe('/api/v1');
    });
});

describe('local Keycloak path', () => {
    test('uses memory only, retries once and leaves legacy storage untouched', async () => {
        const f = fixture(true);
        expect((await f.request({ headers: {}, url: '/users/me' })).headers.Authorization).toBe('Bearer memory-access');
        await f.failure(f.expired());
        expect(f.session.refresh).toHaveBeenCalledWith('memory-access');
        expect(f.client.mock.calls[0][0]._isRetry).toBe(true);
        expect(f.axios.post).not.toHaveBeenCalled();
        expect(f.values.get('accessToken')).toBe('legacy-access');
    });
    test('refresh failure is redacted and sends to login', async () => {
        const f = fixture(true);
        f.session.refresh.mockRejectedValue({ config: { headers: { Authorization: 'secret' } } });
        await expect(f.failure(f.expired())).rejects.toThrow('요청을 완료하지 못했습니다.');
        expect(f.goToLogin).toHaveBeenCalledWith('session');
    });
    test('repeated expiry cannot loop refresh', async () => {
        const f = fixture(true), error = f.expired();
        error.config._isRetry = true;
        await expect(f.failure(error)).rejects.toBeDefined();
        expect(f.session.refresh).not.toHaveBeenCalled();
        expect(f.goToLogin).toHaveBeenCalledWith('session');
    });
    test.each([['T004', 'unlinked'], ['E401-1', 'ownership'], ['T003', 'session']])('%s stops restoration with reason %s', async (code, reason) => {
        const f = fixture(true), error = f.expired();
        error.response.data.code = code;
        const safe = await f.failure(error).catch(e => e);
        expect(safe.config).toBeUndefined();
        expect(safe.response.data.code).toBe(code);
        expect(f.goToLogin).toHaveBeenCalledWith(reason);
        expect(f.session.refresh).not.toHaveBeenCalled();
    });
    test('MVC ownership errors use errorCode whereas token filter errors use code', async () => {
        const f = fixture(true), error = f.expired();
        error.response.data = { errorCode: 'E401-1', message: '인증되지 않은 사용자입니다.' };
        await expect(f.failure(error)).rejects.toBeDefined();
        expect(f.goToLogin).toHaveBeenCalledWith('ownership');
        expect(f.session.refresh).not.toHaveBeenCalled();
    });
    test.each(['/auth/tokens', '/auth/refresh', '/auth/logout', '/api/v1/auth/tokens'])('blocks legacy token endpoint %s', async url => {
        await expect(fixture(true).request({ url, headers: {} })).rejects.toThrow('Keycloak');
    });
    test.each(['https://other.invalid/api', '//other.invalid/api'])('does not attach tokens to external URL %s', async url => {
        await expect(fixture(true).request({ url, headers: {} })).rejects.toThrow('로컬 API');
    });
});

test('legacy 401 without a bound request propagates the original error', async () => {
    const f = fixture();
    const error = { response: { status: 401, data: { code: 'T002' } } };
    await expect(f.failure(error)).rejects.toBe(error);
    expect(f.axios.post).not.toHaveBeenCalled();
});

test('Keycloak timeout keeps its classification after request metadata is removed', async () => {
    const f = fixture(true);
    const safe = await f.failure({ code: 'ECONNABORTED', config: { headers: {} } }).catch(error => error);
    expect(safe.config).toBeUndefined();
    expect(normalizeApiError(safe).kind).toBe('timeout');
    expect(f.goToLogin).not.toHaveBeenCalled();
});
