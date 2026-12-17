import axios from '/assets/lib/axios/axios.min.js';
import { setupInterceptors } from '/src/core/api/interceptors.js';

const API_URL = "/api/v1";

//axios 인스턴스 생성
//응답대기 5초
const apiClient = axios.create({
    baseURL: API_URL,
    timeout: 5000,
    withCredentials: true
});

setupInterceptors(apiClient, { keycloakAudience: 'bapsang-api' });

export default apiClient;

