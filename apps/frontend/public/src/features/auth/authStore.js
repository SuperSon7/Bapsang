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
     * 사용자 ID만 조회하는 편의 함수
     * @returns {number|null} 사용자 ID 또는 null
     */
    getUserId: function() {
        const user = this.getUser();
        return user ? user.id : null;
    },

    /**
     * 사용자 닉네임만 조회하는 편의 함수
     * @returns {string|null} 사용자 닉네임 또는 null
     */
    getNickname: function() {
        const user = this.getUser();
        return user ? user.nickname : null;
    },

    /**
     * 프로필 이미지 URL만 조회하는 편의 함수
     * @returns {string|null} 프로필 이미지 URL 또는 null
     */
    getProfileImageUrl: function() {
        const user = this.getUser();
        return user ? user.presignedProfileImageUrl : null;
    },

    /**
     * 사용자 정보를 부분적으로 업데이트
     * 기존 정보를 유지하면서 제공된 필드만 업데이트
     * @param {Object} updates - 업데이트할 필드들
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
     * 모든 인증 관련 데이터를 삭제 (로그아웃 시 사용)
     * - localStorage의 사용자 정보
     * - localStorage의 액세스 토큰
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
     * 액세스 토큰만 조회하는 편의 함수
     * @returns {string|null} 액세스 토큰 또는 null
     */
    getAccessToken: function() {
        if (localAuthEnabled) return restoredSession?.getAccessToken();
        return localStorage.getItem('accessToken');
    },

    /**
     * 액세스 토큰만 저장하는 편의 함수
     * @param {string} token - 액세스 토큰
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
