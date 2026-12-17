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
