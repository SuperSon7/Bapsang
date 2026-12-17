const axios = require('./public/assets/lib/axios.min.js');
const browserModules = require('./test/browser-modules.cjs');

function setup({ pathname = '/index', document } = {}) {
    const adapter = jest.fn(() => { throw new Error('Unexpected Axios request'); });
    const localStorage = { getItem: jest.fn().mockReturnValue(null), removeItem: jest.fn() };
    const location = { pathname, href: pathname };
    const toast = { error: jest.fn() };
    const load = browserModules({
        axios: axios.create({ adapter }), localStorage, document, window: { location, toast },
        console: { log: jest.fn(), warn: jest.fn(), error: jest.fn() },
    });
    return { load, adapter, localStorage, location, toast };
}

// Axios adapters reject non-2xx responses and attach the original request config.
function rejectNext(adapter, status, data) {
    const error = status
        ? new axios.AxiosError('Request failed with status code ' + status,
            status >= 500 ? 'ERR_BAD_RESPONSE' : 'ERR_BAD_REQUEST', undefined, undefined,
            { status, data: JSON.stringify(data), headers: {} })
        : new axios.AxiosError('Network Error', 'ERR_NETWORK');
    adapter.mockImplementationOnce(async config => {
        error.config = config;
        throw error;
    });
    return error;
}

test('2xx passes the decoded response body through the post API', async () => {
    const { adapter, load } = setup();
    const { getPost } = await load('/src/features/posts/api/postApi.js');
    const body = { postId: 'sample', title: '저녁 밥상' };
    adapter.mockImplementationOnce(async config => ({ status: 200, config, headers: {}, data: JSON.stringify(body) }));

    await expect(getPost('sample')).resolves.toEqual(body);
    expect(adapter).toHaveBeenCalledTimes(1);
    expect(adapter.mock.calls[0][0]).toMatchObject({ baseURL: '/api/v1', method: 'get', url: '/posts/sample' });
});

test('login can read both the response headers and the JSON body via returnFullResponse', async () => {
    const { adapter, load } = setup();
    const { login } = await load('/src/features/auth/api/authApi.js');
    adapter.mockImplementationOnce(async config => ({
        status: 200, config, headers: { authorization: 'Bearer fixture' }, data: { nickname: '테스트' },
    }));

    await expect(login('tester@example.test', 'fixture')).resolves.toEqual({ nickname: '테스트', authHeader: 'Bearer fixture' });
});

test.each([
    [404, { errorCode: 'E404-1', message: '해당 리소스를 찾을 수 없습니다.' }],
    [500, { errorCode: 'E500-1', message: '서버가 아파요.' }],
])('HTTP %i preserves the same Axios error and server body for the caller', async (status, data) => {
    const { adapter, load, localStorage, location } = setup();
    const { getPost } = await load('/src/features/posts/api/postApi.js');
    const error = rejectNext(adapter, status, data);

    await expect(getPost('sample')).rejects.toBe(error);
    expect(error.response).toMatchObject({ status, data });
    expect(adapter).toHaveBeenCalledTimes(1);
    expect(localStorage.removeItem).not.toHaveBeenCalled();
    expect(location.href).toBe('/index');
});

test('a network failure reaches the caller without an HTTP response or login redirect', async () => {
    const { adapter, load, localStorage, location } = setup();
    const { getPost } = await load('/src/features/posts/api/postApi.js');
    const error = rejectNext(adapter);

    await expect(getPost('sample')).rejects.toBe(error);
    expect(error.code).toBe('ERR_NETWORK');
    expect(error.response).toBeUndefined();
    expect(adapter).toHaveBeenCalledTimes(1);
    expect(localStorage.removeItem).not.toHaveBeenCalled();
    expect(location.href).toBe('/index');
});

test('a 401 with T002 triggers the legacy refresh request', async () => {
    const { adapter, load } = setup();
    const { getPost } = await load('/src/features/posts/api/postApi.js');
    rejectNext(adapter, 401, { code: 'T002' });
    const refreshFailure = rejectNext(adapter, 401, { code: 'T003' });

    await expect(getPost('sample')).rejects.toBe(refreshFailure);
    expect(adapter).toHaveBeenCalledTimes(2);
    expect(adapter.mock.calls[1][0]).toMatchObject({ method: 'post', url: '/api/v1/auth/refresh', withCredentials: true });
});

test.each([{ code: 'T001' }, { code: 'T003' }, { errorCode: 'E401-1' }])(
    'other 401 responses clear legacy access and direct the caller to login (%j)', async data => {
        const { adapter, load, localStorage, location } = setup();
        const { getPost } = await load('/src/features/posts/api/postApi.js');
        const error = rejectNext(adapter, 401, data);

        await expect(getPost('sample')).rejects.toBe(error);
        expect(adapter).toHaveBeenCalledTimes(1);
        expect(localStorage.removeItem).toHaveBeenCalledWith('accessToken');
        expect(location.href).toBe('/login');
    }
);

test.each([
    ['business error', 400, { errorCode: 'E400-1', message: '입력값이 유효하지 않습니다.' }, '로그인 중 오류가 발생했습니다.'],
    ['invalid credentials', 401, { code: 'T001' }, '이메일 또는 비밀번호가 올바르지 않습니다.'],
    ['server error', 500, { errorCode: 'E500-1', message: '서버가 아파요.' }, '로그인 중 오류가 발생했습니다.'],
    ['network failure', undefined, undefined, '로그인 중 오류가 발생했습니다.'],
])('login shows its own toast when the API rejects with %s', async (_label, status, data, message) => {
    const listeners = {};
    const fields = {
        'login-form': { addEventListener: (event, listener) => { listeners[event] = listener; } },
        email: { value: 'tester@example.test' }, password: { value: 'fixture' },
    };
    const document = { getElementById: id => fields[id] };
    const { load, adapter, toast, location } = setup({ pathname: '/login', document });
    location.href = '/login?redirect=/index';
    await load('/src/features/auth/pages/login/login.js');
    rejectNext(adapter, status, data);

    await listeners.submit({ preventDefault() {} });
    expect(adapter).toHaveBeenCalledTimes(1);
    expect(adapter.mock.calls[0][0]).toMatchObject({ method: 'post', url: '/auth/tokens' });
    expect(toast.error).toHaveBeenCalledTimes(1);
    expect(toast.error).toHaveBeenCalledWith(message);
    expect(location.href).toBe('/login?redirect=/index');
});
