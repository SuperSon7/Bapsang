import { authReady, authSession, goToLogin, isAuthenticated, localAuthEnabled } from './authSession.js';
import { getUser, setUser, clearStoredAuth } from './authProfile.js';

let restoredSession;
const ready = localAuthEnabled ? authReady.then(async () => {
    restoredSession = authSession;
    const path = location.pathname.replace(/\/+$/, '') || '/';
    if (path === '/password' || path === '/signup' || /\/auth\/pages\/(settings|signup)\//.test(path)) {
        try { await authSession.account(); }
        catch { location.replace('/login?reason=managed'); }
    } else if (path === '/post' || /^\/post\/[^/]+\/edit$/.test(path) || path.startsWith('/user/')
        || /\/features\/(posts\/pages\/(create|edit)|user\/pages)\//.test(path)) {
        if (!isAuthenticated()) goToLogin();
    }
}) : Promise.resolve();
export const authStore = {
    ready,
    getUser,
    setUser,
    /**
     * Profiles from /users/me omit id; an empty cache returns null.
     * @returns {string|number|null|undefined}
     */
    getUserId: function() {
        const user = this.getUser();
        return user ? user.id : null;
    },

    /**
     * 사용자 닉네임만 조회하는 편의 함수
     * @returns {string|null|undefined} 사용자 닉네임 또는 null
     */
    getNickname: function() {
        const user = this.getUser();
        return user ? user.nickname : null;
    },

    /**
     * The nickname-only fallback has no image field.
     * @returns {string|null|undefined}
     */
    getProfileImageUrl: function() {
        const user = this.getUser();
        return user ? user.presignedProfileImageUrl : null;
    },

    /**
     * Merge supplied display fields into the current cached profile.
     * @param {Partial<import('./authProfile.js').StoredProfile>} updates
     * @returns {void}
     */
    updateUser: function(updates) {
        const currentUser = this.getUser();
        if (!currentUser) {
            console.warn('authStore.updateUser: 저장된 사용자 정보가 없습니다.');
            return;
        }
        const updatedUser = { ...currentUser, ...updates };
        this.setUser(updatedUser);
    },

    /**
     * Clear the adapter session when active and remove legacy storage.
     * @returns {void}
     */
    clearAuth: function() {
        if (localAuthEnabled) authSession?.clear();
        clearStoredAuth();
    },

    /**
     * 사용자 인증 여부 확인
     * @returns {boolean} 로그인 여부
     */
    isAuthenticated() {
        return (!localAuthEnabled || Boolean(restoredSession)) && isAuthenticated();
    },

    /**
     * In local mode readiness and adapter state govern token availability.
     * @returns {string|null|undefined}
     */
    getAccessToken: function() {
        if (localAuthEnabled) return restoredSession?.getAccessToken();
        return localStorage.getItem('accessToken');
    },

    /**
     * Store a nonempty legacy access token in localStorage.
     * @param {string} token
     * @returns {void}
     * @throws {Error} In local Keycloak mode, calling this setter throws because tokens stay in adapter memory.
     */
    setAccessToken: function(token) {
        if (localAuthEnabled) throw new Error('Local tokens are managed in memory by Keycloak');
        if (!token) {
            console.warn('authStore.setAccessToken: 토큰이 제공되지 않았습니다.');
            return;
        }
        localStorage.setItem('accessToken', token);
    }
};
