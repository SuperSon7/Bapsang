const { setImmediate: nextTurn } = require('node:timers/promises');
const { setup, rejectNext, axiosError } = require('./test/browser-axios.cjs');

const refreshPath = '/api/v1/auth/refresh';
const renewedHeaders = { authorization: 'Bearer fixture-renewed' };

test('T002 refreshes and replays the same PATCH with its body and the renewed bearer', async () => {
    const { adapter, load, localStorage, location } = setup({ initialToken: 'fixture-old' });
    const { updatePost } = await load('/src/features/posts/api/postApi.js');
    const body = { title: '새 제목', content: '새 내용', postImageKey: null };
    const result = { postId: 'sample', ...body };
    rejectNext(adapter, 401, { code: 'T002' });
    adapter.mockImplementationOnce(async config => ({ config, status: 200, headers: renewedHeaders }));
    adapter.mockImplementationOnce(async config => ({ config, status: 200, headers: {}, data: result }));

    await expect(updatePost('sample', body.title, body.content, body.postImageKey)).resolves.toEqual(result);
    expect(adapter).toHaveBeenCalledTimes(3);
    const [[first], [refresh], [retry]] = adapter.mock.calls;
    for (const request of [first, retry]) {
        expect(request).toMatchObject({ method: 'patch', baseURL: '/api/v1', url: '/posts/sample' });
        expect(JSON.parse(request.data)).toEqual(body);
    }
    expect(refresh).toMatchObject({ method: 'post', url: refreshPath, withCredentials: true });
    expect(retry.headers.get('Authorization')).toBe('Bearer fixture-renewed');
    expect(localStorage.getItem('accessToken')).toBe('fixture-renewed');
    expect(location.href).toBe('/index');
});

// Hold the refresh response until all three T002 handlers have run. Only the adapter is simulated.
async function startBatch() {
    const { adapter, load, localStorage, location } = setup({ initialToken: 'fixture-old' });
    const { getPost } = await load('/src/features/posts/api/postApi.js');
    let succeedRefresh, failRefresh;
    const refreshHeaders = new Promise((resolve, reject) => { succeedRefresh = resolve; failRefresh = reject; });
    const ids = ['rice', 'soup', 'kimchi'];
    const firstAttempts = new Set();
    const sends = [];
    adapter.mockImplementation(async config => {
        if (config.url === refreshPath) {
            return { config, status: 200, headers: await refreshHeaders };
        }
        sends.push({ url: config.url, bearer: config.headers.get('Authorization') });
        if (!firstAttempts.has(config.url)) {
            firstAttempts.add(config.url);
            throw axiosError(401, { code: 'T002' }, config);
        }
        return { config, status: 200, headers: {}, data: { path: config.url } };
    });

    const settled = jest.fn();
    const outcomes = Promise.allSettled(ids.map(id => getPost(id).finally(settled)));
    // The mock transport uses only promises. This boundary drains their microtasks without a sleep.
    await nextTurn();
    const paths = ids.map(id => '/posts/' + id);
    expect(sends).toHaveLength(paths.length);
    expect(sends).toEqual(expect.arrayContaining(paths.map(url => ({ url, bearer: 'Bearer fixture-old' }))));
    const refreshCalls = adapter.mock.calls.filter(([config]) => config.url === refreshPath);
    expect(refreshCalls).toHaveLength(1);
    expect(settled).not.toHaveBeenCalled();
    expect(localStorage.getItem('accessToken')).toBe('fixture-old');
    expect(location.href).toBe('/index');
    return { adapter, getPost, settled, localStorage, location, paths, sends, outcomes, succeedRefresh, failRefresh, refreshConfig: refreshCalls[0][0] };
}

test('three expired reads share one refresh and each receives its own retried response', async () => {
    const batch = await startBatch();
    batch.succeedRefresh(renewedHeaders);

    await expect(batch.outcomes).resolves.toEqual(batch.paths.map(path => ({ status: 'fulfilled', value: { path } })));
    expect(batch.adapter).toHaveBeenCalledTimes(7);
    expect(batch.localStorage.getItem('accessToken')).toBe('fixture-renewed');
    expect(batch.location.href).toBe('/index');
    for (const url of batch.paths) {
        expect(batch.sends.filter(send => send.url === url).map(send => send.bearer))
            .toEqual(['Bearer fixture-old', 'Bearer fixture-renewed']);
    }
});

test.each([
    ['HTTP 401', 401],
    ['HTTP 403', 403],
    ['network failure', undefined],
])('refresh %s rejects the leader and both waiters, clears local access and goes to login', async (_label, status) => {
    const batch = await startBatch();
    const error = axiosError(status, { message: 'refresh unavailable' }, batch.refreshConfig);
    batch.failRefresh(error);

    const results = await batch.outcomes;
    expect(results).toHaveLength(3);
    for (const result of results) {
        expect(result.status).toBe('rejected');
        expect(result.reason).toBe(error);
    }
    expect(batch.adapter).toHaveBeenCalledTimes(4);
    expect(batch.localStorage.getItem('accessToken')).toBeNull();
    expect(batch.location.href).toBe('/login');
});

test('a terminal 401 settles every pending call before a late refresh response arrives', async () => {
    const batch = await startBatch();
    const error = rejectNext(batch.adapter, 401, { code: 'T003' });
    await expect(batch.getPost('terminal')).rejects.toBe(error);
    await nextTurn();
    expect(batch.settled).toHaveBeenCalledTimes(3);
    expect(await batch.outcomes).toEqual(batch.paths.map(() => ({ status: 'rejected', reason: error })));
    expect(batch.localStorage.getItem('accessToken')).toBeNull();

    batch.succeedRefresh(renewedHeaders);
    await nextTurn();
    expect(batch.localStorage.setItem).not.toHaveBeenCalled();
    expect(batch.adapter).toHaveBeenCalledTimes(5);
    expect(batch.location.href).toBe('/login');
});

test.each(['rice', 'soup'])('a second expiry on the replay of %s ends the session', async id => {
    const batch = await startBatch();
    batch.adapter.mockImplementation(async config => {
        if (config.url === '/posts/' + id) throw axiosError(401, { code: 'T002' }, config);
        if (config.url === refreshPath) throw new Error('Unexpected second refresh');
        return { config, status: 200, headers: {}, data: { path: config.url } };
    });
    batch.succeedRefresh(renewedHeaders);
    const results = await batch.outcomes;
    const index = batch.paths.indexOf('/posts/' + id);
    expect(results[index]).toMatchObject({ status: 'rejected', reason: { response: { status: 401 } } });
    expect(batch.adapter.mock.calls.filter(([config]) => config.url === refreshPath)).toHaveLength(1);
    expect(batch.adapter.mock.calls.filter(([config]) => config.url === '/posts/' + id)).toHaveLength(2);
    expect(batch.location.href).toBe('/login');
    expect(batch.localStorage.getItem('accessToken')).toBeNull();
});

test('a late expiry from the original token reuses the completed refresh', async () => {
    const { load, adapter } = setup({ initialToken: 'fixture-old' });
    const { getPost } = await load('/src/features/posts/api/postApi.js');
    let release;
    const late = new Promise(resolve => { release = resolve; });
    adapter.mockImplementation(async config => {
        if (config.url === refreshPath) return { config, status: 200, headers: renewedHeaders };
        if (config.headers.get('Authorization') === 'Bearer fixture-old') {
            if (config.url === '/posts/late') await late;
            throw axiosError(401, { code: 'T002' }, config);
        }
        return { config, status: 200, headers: {}, data: config.url };
    });
    const delayed = getPost('late');
    await expect(getPost('first')).resolves.toBe('/posts/first');
    release();
    await expect(delayed).resolves.toBe('/posts/late');
    expect(adapter.mock.calls.filter(([config]) => config.url === refreshPath)).toHaveLength(1);
});

test.each(['success', 'failure', 'cancel'])('older expiry joins the second refresh until %s', async outcome => {
    const { load, adapter, location, localStorage } = setup({ initialToken: 'fixture-old' });
    const { getPost } = await load('/src/features/posts/api/postApi.js');
    let expireOld, finishRefresh, failRefresh;
    const oldResponse = new Promise(resolve => { expireOld = resolve; });
    const secondRefresh = new Promise((resolve, reject) => { finishRefresh = resolve; failRefresh = reject; });
    const sends = [];
    let refreshes = 0;
    adapter.mockImplementation(async config => {
        if (config.url === refreshPath) {
            refreshes++;
            const headers = refreshes === 1 ? renewedHeaders : await secondRefresh;
            return { config, status: 200, headers };
        }
        sends.push([config.url, config.headers.get('Authorization')]);
        if (config._isRetry) return { config, status: 200, headers: {}, data: config.url };
        if (config.url === '/posts/late') await oldResponse;
        throw axiosError(401, { code: 'T002' }, config);
    });
    const late = getPost('late');
    await expect(getPost('first')).resolves.toBe('/posts/first');
    const second = getPost('second');
    const results = Promise.allSettled([late, second]);
    await nextTurn();
    expect(refreshes).toBe(2);
    expireOld();
    await nextTurn();
    const tokensFor = id => sends.filter(([url]) => url === '/posts/' + id).map(([, token]) => token);
    expect(tokensFor('late')).toEqual(['Bearer fixture-old']);
    expect(tokensFor('second')).toEqual(['Bearer fixture-renewed']);

    const latestHeaders = { authorization: 'Bearer fixture-latest' };
    if (outcome === 'success') {
        finishRefresh(latestHeaders);
        expect(await results).toEqual(['late', 'second'].map(id => ({ status: 'fulfilled', value: '/posts/' + id })));
        expect(tokensFor('late')).toEqual(['Bearer fixture-old', latestHeaders.authorization]);
        expect(tokensFor('second')).toEqual(['Bearer fixture-renewed', latestHeaders.authorization]);
        expect(localStorage.getItem('accessToken')).toBe('fixture-latest');
        expect(location.href).toBe('/index');
    } else {
        let error;
        if (outcome === 'failure') {
            error = axiosError(403, {});
            failRefresh(error);
        } else {
            error = rejectNext(adapter, 401, { code: 'T003' });
            await expect(getPost('terminal')).rejects.toBe(error);
        }
        expect(await results).toEqual([late, second].map(() => ({ status: 'rejected', reason: error })));
        finishRefresh(latestHeaders);
        await nextTurn();
        expect(tokensFor('late')).toHaveLength(1);
        expect(tokensFor('second')).toHaveLength(1);
        expect(localStorage.getItem('accessToken')).toBeNull();
        expect(location.href).toBe('/login');
    }
    expect(refreshes).toBe(2);
});
