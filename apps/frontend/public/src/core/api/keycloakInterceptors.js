import { authSession, authReady, goToLogin } from '/src/features/auth/authSession.js';

// Never pass Axios config/headers to UI logging: they contain the bearer token.
function publicError(error) {
    const safe = new Error('요청을 완료하지 못했습니다.');
    if (error.response) safe.response = { status: error.response.status, data: {
        code: error.response.data?.code, errorCode: error.response.data?.errorCode,
    } };
    return safe;
}

export function setupKeycloakInterceptors(client) {
    client.interceptors.request.use(async config => {
        await authReady;
        if (/^\s*(?:[a-z][a-z\d+.-]*:|[\\/]{2})/i.test(config.url)) {
            throw new Error('로컬 API 경로만 사용할 수 있습니다.');
        }
        config.baseURL = '/api/v1';
        if (/^(?:\/api\/v1)?\/?auth\/(tokens|refresh|logout)(?:$|[/?])/.test(config.url)) {
            throw new Error('로컬 로그인은 Keycloak을 사용하세요.');
        }
        const token = authSession?.getAccessToken();
        config.headers = config.headers || {};
        if (token) config.headers.Authorization = `Bearer ${token}`;
        config.headers['Content-Type'] = 'application/json';
        return config;
    });
    client.interceptors.response.use(
        response => response.config.returnFullResponse ? response : response.data,
        async error => {
            if (error.response?.status !== 401) throw publicError(error);
            const original = error.config;
            const code = error.response.data?.code || error.response.data?.errorCode;
            if (code === 'T002' && original && !original._isRetry) {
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
            goToLogin(code === 'T004' ? 'unlinked' : code === 'E401-1' ? 'ownership' : 'session');
            throw publicError(error);
        },
    );
}
