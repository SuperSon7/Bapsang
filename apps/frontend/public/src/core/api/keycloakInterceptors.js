import { genericApiErrorMessage, normalizeApiError, loginReasonForError } from './apiError.js';
import { authSession, authReady, goToLogin } from '/src/features/auth/authSession.js';

// Never pass Axios config/headers to UI logging: they contain the bearer token.
function publicError(error) {
    const safe = new Error(genericApiErrorMessage);
    if (['ERR_NETWORK', 'ECONNABORTED', 'ETIMEDOUT'].includes(error.code)) safe.code = error.code;
    if (error.response) safe.response = { status: error.response.status, data: {
        code: error.response.data?.code, errorCode: error.response.data?.errorCode,
    } };
    return safe;
}

/**
 * Only the first-party API client receives the in-memory access token.
 * @param {import('axios').AxiosInstance} client
 * @param {{keycloakAudience?: string}} [options]
 * @returns {void}
 */
export function setupKeycloakInterceptors(client, { keycloakAudience } = {}) {
    const baseURL = client.defaults.baseURL;
    const base = new URL(baseURL, window.location.origin);
    const firstParty = keycloakAudience === 'bapsang-api' && baseURL === '/api/v1';
    client.interceptors.request.use(async config => {
        await authReady;
        if (typeof config.url !== 'string' || config.baseURL !== baseURL
            || /^\s*(?:[a-z][a-z\d+.-]*:|[\\/]{2})/i.test(config.url)) {
            throw new Error('로컬 API 경로만 사용할 수 있습니다.');
        }
        // Match Axios's base + relative-path joining, then validate the resolved boundary.
        const destination = new URL(baseURL.replace(/\/+$/, '') + '/' + config.url.replace(/^\/+/, ''), window.location.origin);
        if (destination.origin !== base.origin
            || !destination.pathname.startsWith(base.pathname.replace(/\/+$/, '') + '/')) {
            throw new Error('로컬 API 경로만 사용할 수 있습니다.');
        }
        if (firstParty && (/^(?:\/api\/v1)?\/?auth\/(tokens|refresh|logout)(?:$|[/?])/.test(config.url)
            || /^\/api\/v1\/auth\/(tokens|refresh|logout)(?:$|\/)/.test(destination.pathname))) {
            throw new Error('로컬 로그인은 Keycloak을 사용하세요.');
        }
        config.headers = config.headers || {};
        for (const name of Object.keys(config.headers)) {
            if (name.toLowerCase() === 'authorization') delete config.headers[name];
        }
        const token = firstParty && authSession?.getAccessToken();
        if (token) config.headers.Authorization = `Bearer ${token}`;
        config.withCredentials = false;
        config.headers['Content-Type'] = 'application/json';
        return config;
    });
    client.interceptors.response.use(
        response => response.config.returnFullResponse ? response : response.data,
        async error => {
            const normalized = normalizeApiError(error);
            if (!firstParty || normalized.kind !== 'auth') throw publicError(error);
            const original = error.config;
            if (normalized.code === 'T002' && original && !original._isRetry) {
                original._isRetry = true;
                try {
                    const sentToken = (original.headers.Authorization || original.headers.authorization || '').replace(/^Bearer /, '');
                    const token = await authSession.refresh(sentToken);
                    original.headers.Authorization = `Bearer ${token}`;
                    delete original.headers.authorization;
                    return await client(original);
                } catch (failure) {
                    // The retried response already selected its login reason.
                    if (!failure.response) goToLogin('session');
                    throw publicError(failure);
                }
            }
            // D6 is pending: retain forced-login semantics, including E401-1.
            goToLogin(loginReasonForError(normalized));
            throw publicError(error);
        },
    );
}
