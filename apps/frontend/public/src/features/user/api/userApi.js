import apiClient from "/src/core/api/api.js";


// The header and profile form share the first read in this document.
let initialUser;
export function getInitialUser() {
    return initialUser ??= getUser().catch(error => { initialUser = null; throw error; });
}

export async function getUser() {
    try {
        const response = await apiClient.get(`/users/me`);
        return response;
    } catch (error) {
        console.error('유저 조회 실패', error.message);
        throw error;
    }
}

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