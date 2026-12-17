const { setup, rejectNext } = require('./test/browser-axios.cjs');

test.each([
    ['https://example.invalid', '/index'],
    ['//example.invalid', '/index'],
    ['/\\example.invalid', '/index'],
    ['javascript:', '/index'],
    ['/login', '/index'],
    ['/auth/callback', '/index'],
    ['/post/1?sort=old', '/post/1?sort=old'],
])('validates the login return destination %s', async (input, expected) => {
    const { load, location } = setup();
    const { safeReturnPath } = await load('/src/features/auth/returnPath.js');
    expect(safeReturnPath(input, location.origin)).toBe(expected);
});

test('the anonymous guard keeps the path and query for login', async () => {
    const { load, location } = setup({ pathname: '/post/1', search: '?sort=old' });
    await load('/src/features/auth/authGuard.js');
    expect(location.href).toBe('/login?redirect=%2Fpost%2F1%3Fsort%3Dold');
});

test('a terminal 401 sends the current path and query to login', async () => {
    const { load, adapter, location } = setup({ pathname: '/post/1', search: '?sort=old' });
    const { getPost } = await load('/src/features/posts/api/postApi.js');
    const error = rejectNext(adapter, 401, { code: 'T003' });
    await expect(getPost('1')).rejects.toBe(error);
    expect(location.href).toBe('/login?redirect=%2Fpost%2F1%3Fsort%3Dold');
});

test.each([['/post/1?sort=old', '/post/1?sort=old'], ['/auth/callback', '/index']])(
    'the successful login form returns to the validated destination', async (input, expected) => {
        let submit;
        const form = { addEventListener: (_, listener) => { submit = listener; } };
        const document = { getElementById: id => id === 'login-form' ? form : { value: 'fixture' } };
        const authStore = { setAccessToken: jest.fn(), setUser: jest.fn() };
        const { adapter, load, location, toast } = setup({
            pathname: '/login', search: '?redirect=' + encodeURIComponent(input), document, authStore,
        });
        adapter.mockImplementation(async config => ({
            config, status: 200, data: { nickname: 'fixture' }, headers: { authorization: 'Bearer fixture' },
        }));
        await load('/src/features/auth/pages/login/login.js');
        await submit({ preventDefault() {} });
        expect(toast.success).toHaveBeenCalledTimes(1);
        expect(location.href).toBe(expected);
    }
);
