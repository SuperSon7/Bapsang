import apiClient from "/src/core/api/api.js";


// The header and profile form share the first read in this document.
let initialUser;
/**
 * @typedef {{nickname: string, email: string, presignedProfileImageUrl: string|null}} UserProfile
 */

/**
 * Share the first profile request in this document; failures can be retried.
 * @returns {Promise<UserProfile>}
 */
export function getInitialUser() {
    return initialUser ??= getUser().catch(error => { initialUser = null; throw error; });
}

/**
 * Read the signed-in profile.
 * @returns {Promise<UserProfile>}
 */
export async function getUser() {
    try {
        const response = await apiClient.get(`/users/me`);
        return response;
    } catch (error) {
        console.error('유저 조회 실패', error.message);
        throw error;
    }
}

/**
 * Update the supplied fields and return the empty 204 body.
 * @param {string|null} nickname
 * @param {string|null} [profileImageKey]
 * @returns {Promise<''>}
 */
export async function updateUser(nickname, profileImageKey) {
    try {
        const response = await apiClient.patch(`/users/me`, {
            nickname,
            profileImageKey
        });
        return response;
    } catch (error) {
        console.error('유저 정보 수정 실패', error.message);
        throw error;
    }
}

/**
 * Calls PATCH /user/me; the backend withdrawal route is /users/me/withdraw. No matching success contract.
 * @param {string} password
 * @returns {Promise<unknown>}
 */
export async function withdrawUser(password) {
    try {
        const response = await apiClient.patch(`/user/me`, {
            password
        });
        return response;
    } catch (error) {
        console.error('유저 탈퇴 실패', error.message);
        throw error;
    }
}