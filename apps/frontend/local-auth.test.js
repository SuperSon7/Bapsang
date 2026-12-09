const configure = require('./local-auth');

function fixture(env) {
    const routes = new Map();
    const app = { get: (name, handler) => handler ? routes.set(name, handler) : env.NODE_ENV || 'development' };
    configure(app, env);
    const response = { set: jest.fn().mockReturnThis(), type: jest.fn().mockReturnThis(), send: jest.fn() };
    routes.get('/auth/config.js')({}, response);
    return { routes, response };
}

test.each([{}, { NODE_ENV: 'production', KEYCLOAK_ENABLED: 'true' }, { NODE_ENV: 'test', KEYCLOAK_ENABLED: 'true' }])(
    'default and non-development mode do not expose Keycloak routes %j', env => {
        const { routes, response } = fixture(env);
        expect(response.send).toHaveBeenCalledWith('window.LOCAL_AUTH = null;');
        expect(routes.size).toBe(1);
    });

test('only explicit development flag exposes exact localhost configuration', () => {
    const { routes, response } = fixture({ KEYCLOAK_ENABLED: 'true' });
    expect(routes.has('/auth/keycloak.js')).toBe(true);
    expect(routes.has('/auth/deprecations.js')).toBe(true);
    expect(response.send.mock.calls[0][0]).toContain('http://localhost:3000');
    expect(response.set).toHaveBeenCalledWith('Cache-Control', 'no-store');
});

test.each(['https://example.com', 'http://localhost:3000/path', 'http://user:pass@localhost:3000'])('rejects non-local origin %s', FRONTEND_ORIGIN => {
    expect(() => fixture({ KEYCLOAK_ENABLED: 'true', FRONTEND_ORIGIN })).toThrow();
});
