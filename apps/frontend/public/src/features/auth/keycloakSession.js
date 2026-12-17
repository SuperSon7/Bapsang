/**
 * @typedef {object} KeycloakSession
 * @property {Promise<boolean>} ready
 * @property {() => (string|null|undefined)} getAccessToken
 * @property {() => boolean} isLoggingOut
 * @property {() => void} clear
 * @property {() => Promise<void>} account
 * @property {(path: string|null) => Promise<void>} login
 * @property {() => string} returnPath
 * @property {(rejectedToken?: string) => Promise<string>} refresh
 * @property {() => Promise<void>} logout
 */
import { safeReturnPath } from './returnPath.js';

// Tokens belong to the adapter instance. Only PKCE transaction metadata crosses documents.
/**
 * Start PKCE and keep tokens in the adapter instance.
 * @param {import('keycloak-js').default} adapter
 * @param {import('./authConfig.js').LocalAuthConfig} config
 * @param {Window} [browser]
 * @returns {KeycloakSession}
 */
export function createKeycloakSession(adapter, config, browser = window) {
    let refreshPromise;
    let generation = 0;
    let stopped = false;
    let loggingOut = false;
    const callback = `${config.origin}/auth/callback`;
    const loginPage = `${config.origin}/login`;
    const isLogin = browser.location.pathname === '/login'
        || browser.location.pathname.includes('/auth/pages/login/');
    const clear = () => { generation++; stopped = true; adapter.clearToken(); };
    const ready = adapter.init({
        ...(isLogin ? {} : { onLoad: 'check-sso' }),
        flow: 'standard', pkceMethod: 'S256', responseMode: 'fragment',
        redirectUri: callback, checkLoginIframe: false, enableLogging: false,
        silentCheckSsoRedirectUri: `${config.origin}/auth/silent-check-sso.html`,
        silentCheckSsoFallback: false,
    }).then(authenticated => {
        if (browser.location.origin !== config.origin) { clear(); return false; }
        return authenticated;
    }).catch(() => { clear(); return false; });
    return {
        ready,
        getAccessToken: () => stopped ? null : adapter.token,
        isLoggingOut: () => loggingOut,
        clear,
        async account() {
            await ready;
            // Generic OIDC adapters cannot construct Keycloak account URLs.
            const account = new URL(`${config.issuer.replace(/\/$/, '')}/account`);
            account.searchParams.set('referrer', config.clientId);
            account.searchParams.set('referrer_uri', callback);
            browser.location.assign(account.href);
        },
        async login(path) {
            await ready;
            browser.sessionStorage.setItem('bapsang-return-to', safeReturnPath(path, config.origin));
            return adapter.login({ redirectUri: callback });
        },
        returnPath() {
            const path = browser.sessionStorage.getItem('bapsang-return-to');
            browser.sessionStorage.removeItem('bapsang-return-to');
            return safeReturnPath(path, config.origin);
        },
        async refresh(rejectedToken) {
            await ready;
            if (stopped || !adapter.token) throw new Error('Session ended');
            if (rejectedToken && rejectedToken !== adapter.token) return adapter.token;
            if (!refreshPromise) {
                const started = generation;
                refreshPromise = adapter.updateToken(-1).then(() => {
                    if (stopped || started !== generation) {
                        adapter.clearToken();
                        throw new Error('Session ended');
                    }
                    return adapter.token;
                }).catch(() => { clear(); throw new Error('Session refresh failed'); })
                    .finally(() => { refreshPromise = null; });
            }
            return refreshPromise;
        },
        async logout() {
            await ready;
            loggingOut = true;
            stopped = true;
            generation++;
            // POST keeps id_token_hint out of URL history and referrers.
            const form = browser.document.createElement('form');
            form.method = 'POST';
            form.action = adapter.createLogoutUrl({ logoutMethod: 'POST' });
            form.hidden = true;
            for (const [name, value] of Object.entries({
                id_token_hint: adapter.idToken, client_id: config.clientId, post_logout_redirect_uri: loginPage,
            })) {
                if (!value) continue;
                const input = browser.document.createElement('input');
                input.type = 'hidden'; input.name = name; input.value = value;
                form.appendChild(input);
            }
            browser.document.body.appendChild(form);
            try { form.submit(); } finally { form.remove(); clear(); }
        },
    };
}
