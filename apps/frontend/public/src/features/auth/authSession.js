import { createKeycloakSession } from './keycloakSession.js';

export const localAuthEnabled = Boolean(window.LOCAL_AUTH);
export let authSession = null;
export const authReady = localAuthEnabled ? (async () => {
    const config = window.LOCAL_AUTH;
    if (location.origin !== config.origin) throw new Error('Local authentication origin mismatch');
    // Remove legacy residue before enabling the local path; never migrate tokens.
    for (const storage of [localStorage, sessionStorage]) {
        for (const key of ['accessToken', 'refreshToken', 'idToken', 'currentUser']) storage.removeItem(key);
    }
    const { default: Keycloak } = await import('/auth/keycloak.js');
    authSession = createKeycloakSession(new Keycloak({ oidcProvider: config.issuer, clientId: config.clientId }), config);
    const authenticated = await authSession.ready;
    if (authenticated) {
        const response = await fetch('/api/v1/users/me', {
            headers: { Authorization: `Bearer ${authSession.getAccessToken()}` }, credentials: 'omit',
        });
        if (!response.ok) {
            const data = await response.json().catch(() => ({}));
            goToLogin(data.code === 'T004' ? 'unlinked' : 'session');
            return false;
        }
        window.authStore?.setUser(await response.json());
    }
    return authenticated;
})().catch(() => { authSession?.clear(); return false; }) : Promise.resolve(false);

export function goToLogin(reason = 'session') {
    authSession?.clear();
    window.authStore?.clearAuth();
    const query = new URLSearchParams({ reason, redirect: location.pathname + location.search });
    location.replace(`/login?${query}`);
}
