import { localAuthEnabled } from './authConfig.js';

let memoryUser = null;

export function setUser(user) {
    if (localAuthEnabled) { memoryUser = user; return; }
    if (user) localStorage.setItem('currentUser', JSON.stringify(user));
    else console.warn('authStore.setUser: userData가 제공되지 않았습니다.');
}

export function getUser() {
    if (localAuthEnabled) return memoryUser;
    const cached = localStorage.getItem('currentUser');
    return cached ? JSON.parse(cached) : null;
}

export function clearStoredAuth() {
    memoryUser = null;
    localStorage.removeItem('currentUser');
    localStorage.removeItem('accessToken');
}
