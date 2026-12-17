import { localAuthEnabled } from './authConfig.js';

/**
 * @typedef {{nickname?: string, email?: string, presignedProfileImageUrl?: string|null, id?: string|number}} StoredProfile A legacy fallback can contain just nickname; /users/me supplies no id.
 */
let memoryUser = null;

/**
 * Cache the display profile in memory (Keycloak) or localStorage (legacy).
 * @param {StoredProfile|null} user
 * @returns {void}
 */
export function setUser(user) {
    if (localAuthEnabled) { memoryUser = user; return; }
    if (user) localStorage.setItem('currentUser', JSON.stringify(user));
    else console.warn('authStore.setUser: userData가 제공되지 않았습니다.');
}

/**
 * Read the current mode’s cached profile.
 * @returns {StoredProfile|null}
 */
export function getUser() {
    if (localAuthEnabled) return memoryUser;
    const cached = localStorage.getItem('currentUser');
    return cached ? JSON.parse(cached) : null;
}

/**
 * Drop the cached profile and legacy token.
 * @returns {void}
 */
export function clearStoredAuth() {
    memoryUser = null;
    localStorage.removeItem('currentUser');
    localStorage.removeItem('accessToken');
}
