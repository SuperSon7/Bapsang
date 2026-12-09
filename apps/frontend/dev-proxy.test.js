const http = require('node:http');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const { createInterface } = require('node:readline');
const axios = require('axios');

let frontend;
let upstream;
let target;

async function startFrontend(mode) {
    frontend = spawn(process.execPath, [require.resolve('./server')], {
        env: { ...process.env, NODE_ENV: mode, BACKEND_URL: target, PORT: '0' },
        stdio: ['ignore', 'pipe', 'inherit'],
        windowsHide: true,
    });
    const lines = createInterface({ input: frontend.stdout });
    for await (const line of lines) {
        const match = line.match(/^Server started on port (\d+)$/);
        if (match) {
            return axios.create({
                baseURL: `http://127.0.0.1:${match[1]}`,
                proxy: false,
                validateStatus: () => true,
            });
        }
    }
    throw new Error('Frontend exited before listening');
}

beforeEach(async () => {
    upstream = http.createServer();
    upstream.listen(0, '127.0.0.1');
    await once(upstream, 'listening');
    target = `http://127.0.0.1:${upstream.address().port}`;
});

afterEach(async () => {
    jest.restoreAllMocks();
    if (frontend && frontend.exitCode === null && frontend.signalCode === null) {
        const exited = once(frontend, 'exit');
        frontend.kill();
        await exited;
    }
    if (upstream.listening) await new Promise(resolve => upstream.close(resolve));
});

test('forwards the original URL, body, bearer header and session cookies', async () => {
    const loginPath = '/api/v1/auth/tokens?next=%2Fuser%2Fme&tag=a&tag=b';
    const cookieFlags = 'HttpOnly; Secure; SameSite=None';
    const bearer = 'Bearer test-access';
    upstream.on('request', async (req, res) => {
        const chunks = [];
        for await (const chunk of req) chunks.push(chunk);
        const isLogin = req.url === loginPath;
        if (isLogin) {
            res.setHeader('Authorization', bearer);
            res.setHeader('Set-Cookie', [
                `refreshToken=test-refresh; Domain=backend.local; Path=/auth/refresh; ${cookieFlags}`,
                'theme=light; Path=/',
            ]);
        }
        res.writeHead(isLogin ? 201 : 200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({
            method: req.method, url: req.url, body: Buffer.concat(chunks).toString(),
            cookie: req.headers.cookie, authorization: req.headers.authorization,
        }));
    });
    const client = await startFrontend('development');
    const login = await client.post(loginPath, { nickname: 'proxy' });
    expect(login.status).toBe(201);
    expect(login.data).toMatchObject({
        method: 'POST', url: loginPath, body: JSON.stringify({ nickname: 'proxy' }),
    });
    expect(login.headers.authorization).toBe(bearer);
    expect(login.headers['set-cookie']).toEqual([
        `refreshToken=test-refresh; Path=/api/v1/auth; ${cookieFlags}`, 'theme=light; Path=/',
    ]);
    const cookie = login.headers['set-cookie'].map(value => value.split(';')[0]).join('; ');
    const refresh = await client.post('/api/v1/auth/refresh', null, {
        headers: { Cookie: cookie, Authorization: login.headers.authorization },
    });
    expect(refresh.data).toMatchObject({ url: '/api/v1/auth/refresh', cookie, authorization: bearer });
});

test('serves frontend routes and excludes adjacent API prefixes', async () => {
    const received = jest.fn((_req, res) => res.end());
    upstream.on('request', received);
    const client = await startFrontend('development');
    expect((await client.get('/login')).status).toBe(200);
    expect((await client.get('/api/v10/posts')).status).toBe(404);
    expect(received).not.toHaveBeenCalled();
});

test('returns a gateway error when the backend is down and keeps serving pages', async () => {
    await new Promise(resolve => upstream.close(resolve));
    const client = await startFrontend('development');
    expect((await client.get('/api/v1/posts')).status).toBe(502);
    expect((await client.get('/login')).status).toBe(200);
});

test('preserves the production API fallback with the container PM2 environment', async () => {
    const received = jest.fn((_req, res) => res.end());
    upstream.on('request', received);
    jest.replaceProperty(process, 'env', { ...process.env, NODE_ENV: 'production' });
    const pm2Env = require('./pm2/ecosystem.config').apps[0].env;
    const client = await startFrontend({ ...process.env, ...pm2Env }.NODE_ENV);
    const response = await client.get('/api/v1/posts');
    expect(response.status).toBe(404);
    expect(response.headers['content-type']).toContain('text/html');
    expect((await client.get('/')).status).toBe(200);
    expect(received).not.toHaveBeenCalled();
});
