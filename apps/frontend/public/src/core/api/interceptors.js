import axios from '/assets/lib/axios/axios.min.js';
import { localAuthEnabled } from '/src/features/auth/authSession.js';
import { setupKeycloakInterceptors } from './keycloakInterceptors.js';
import { redirectToLogin } from '../../features/auth/returnPath.js';

let activeRefresh = null;
let sessionGeneration = 0;
let tokenVersion = 0;

function endSession(error) {
    sessionGeneration++;
    if (activeRefresh) {
        activeRefresh.cancel(error);
        activeRefresh = null;
    }
    localStorage.removeItem('accessToken');
    redirectToLogin(window.location);
}

function refreshAccessToken() {
    if (activeRefresh) return activeRefresh.promise;
    const flight = {};
    activeRefresh = flight;
    const cancelled = new Promise((_, reject) => { flight.cancel = reject; });
    async function renew() {
        const response = await axios.post('/api/v1/auth/refresh', null, {
            withCredentials: true,
            headers: { 'Content-Type': 'application/json' },
        });
        // A terminal 401 may already have ended this session while the cookie request was in flight.
        if (activeRefresh !== flight) return;
        const header = response.headers.authorization || response.headers.Authorization;
        const token = header?.startsWith('Bearer ') && header.slice(7).trim();
        if (!token) throw new Error('갱신된 토큰이 없습니다.');
        localStorage.setItem('accessToken', token);
        tokenVersion++;
    }
    flight.promise = Promise.race([renew(), cancelled]).catch(error => {
        if (activeRefresh === flight) endSession(error);
        throw error;
    }).finally(() => {
        if (activeRefresh === flight) activeRefresh = null;
    });
    return flight.promise;
}

/**
 * Install request and response handlers on this client once. Successful requests expose response.data unless returnFullResponse is set.
 * @param {import('axios').AxiosInstance} apiClient
 * @param {{keycloakAudience?: string}} [options]
 * @returns {void}
 */
export const setupInterceptors = (apiClient, options) => {
    if (localAuthEnabled) return setupKeycloakInterceptors(apiClient, options);
    // 요청 인터셉터
    apiClient.interceptors.request.use(
        (config) => {
            if (config._isRetry && config._legacySession !== sessionGeneration) throw new Error('Session ended');
            config._legacySession = sessionGeneration;
            config._legacyTokenVersion = tokenVersion;
            const accessToken = localStorage.getItem("accessToken");
            if (accessToken) {
                config.headers['Authorization'] = `Bearer ${accessToken}`;
            }
            config.headers['Content-Type'] = 'application/json';
            return config;
        },
        (error) => {
            console.log('Request Interceptor Error: ', error);
            return Promise.reject(error);
        }
    );

    // 응답 인터셉터
    apiClient.interceptors.response.use(
        (response) => {
            if (response.config.returnFullResponse) {
                return response;
            }
            return response.data;
        },
        async (error) => {
            const originalRequest = error.config;

            // 응답 자체가 없거나(네트워크 오류 등), 401이 아니면 그냥 실패 처리
            if (!error.response || error.response.status !== 401) {
                console.error('Axios 실패 (Non-401):', error);
                return Promise.reject(error);
            }

            if (originalRequest?._legacySession !== sessionGeneration) throw error;
            if (error.response.data?.code !== 'T002' || originalRequest._isRetry) {
                endSession(error);
                throw error;
            }

            originalRequest._isRetry = true;
            if (activeRefresh || originalRequest._legacyTokenVersion === tokenVersion) await refreshAccessToken();
            if (originalRequest._legacySession !== sessionGeneration) throw error;
            return apiClient(originalRequest);
        }
    );
};
