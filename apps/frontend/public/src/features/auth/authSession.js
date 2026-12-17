import { normalizeApiError, loginReasonForError } from '/src/core/api/apiError.js';
import { createKeycloakSession } from './keycloakSession.js';

import { localConfig, localAuthEnabled } from './authConfig.js';
import { setUser, clearStoredAuth } from './authProfile.js';

export { localAuthEnabled };
/**
 * @type {import('./keycloakSession.js').KeycloakSession|null}
 */
export let authSession = null;
let loginRedirectStarted = false;
/**
 * @type {Promise<boolean>} Resolves after local SSO and profile restoration; false in legacy mode.
 */
export const authReady = localAuthEnabled ? (async () => {
    const config = localConfig;
    if (location.origin !== config.origin) throw new Error('Local authentication origin mismatch');
    // Remove legacy residue before enabling the local path; never migrate tokens.
    for (const storage of [localStorage, sessionStorage]) {
        for (const key of ['accessToken', 'refreshToken', 'idToken', 'currentUser']) storage.removeItem(key);
    }
    const { default: Keycloak } = await import('/auth/keycloak.js');
    authSession = createKeycloakSession(new Keycloak({ oidcProvider: config.issuer, clientId: config.clientId }), config);
    window.addEventListener('pagehide', () => authSession.clear());
    window.addEventListener('pageshow', event => { if (event.persisted) location.reload(); });
    const authenticated = await authSession.ready;
    if (authenticated) {
        const response = await fetch('/api/v1/users/me', {
            headers: { Authorization: `Bearer ${authSession.getAccessToken()}` }, credentials: 'omit',
        });
        if (!response.ok) {
            const data = await response.json().catch(() => ({}));
            const error = normalizeApiError({ response: { status: response.status, data } });
            goToLogin(loginReasonForError(error, { restoringProfile: true }));
            return false;
        }
        setUser(await response.json());
    }
    return authenticated;
})().catch(() => { authSession?.clear(); return false; }) : Promise.resolve(false);

/**
 * Read the active mode’s access-token state.
 * @returns {boolean}
 */
export function isAuthenticated() {
    return Boolean(localAuthEnabled ? authSession?.getAccessToken() : localStorage.getItem('accessToken'));
}

/**
 * Clear the session and redirect once with the current return path.
 * @param {string} [reason]
 * @returns {void}
 */
export function goToLogin(reason = 'session') {
    if (loginRedirectStarted || authSession?.isLoggingOut()) return;
    loginRedirectStarted = true;
    authSession?.clear();
    clearStoredAuth();
    const query = new URLSearchParams({ reason, redirect: location.pathname + location.search });
    location.replace(`/login?${query}`);
}
