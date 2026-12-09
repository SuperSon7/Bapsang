const path = require('path');

function localOrigin(value) {
    const url = new URL(value);
    if (url.protocol !== 'http:' || url.hostname !== 'localhost' || url.username || url.password
        || url.search || url.hash || url.pathname !== '/') throw new Error('Expected a localhost HTTP origin');
    return url.origin;
}

module.exports = function configureLocalAuth(app, env = process.env) {
    let config = null;
    if (env.NODE_ENV !== 'production' && app.get('env') === 'development' && env.KEYCLOAK_ENABLED === 'true') {
        const origin = localOrigin(env.FRONTEND_ORIGIN || 'http://localhost:3000');
        const issuerOrigin = localOrigin(env.KEYCLOAK_ORIGIN || 'http://localhost:18080');
        config = { origin, issuer: `${issuerOrigin}/realms/bapsang-local`, clientId: 'bapsang-local-web' };
        app.get('/auth/keycloak.js', (_req, res) => res.sendFile(require.resolve('keycloak-js')));
        app.get('/auth/deprecations.js', (_req, res) => res.sendFile(path.join(path.dirname(require.resolve('keycloak-js')), 'deprecations.js')));
        app.get('/auth/callback', (_req, res) => res.sendFile(path.join(__dirname,
            'public/src/features/auth/pages/login/login.html')));
        app.get('/auth/silent-check-sso.html', (_req, res) => res.type('html').send(
            '<!doctype html><html><body><script>parent.postMessage(location.href, location.origin)</script></body></html>'));
    }
    app.get('/auth/config.js', (_req, res) => {
        res.set('Cache-Control', 'no-store').type('js').send(`window.LOCAL_AUTH = ${JSON.stringify(config)};`);
    });
};
