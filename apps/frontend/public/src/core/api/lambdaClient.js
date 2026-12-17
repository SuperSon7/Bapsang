import axios from '/assets/lib/axios/axios.min.js';
// /src/core/api/lambdaClient.js
import { setupInterceptors } from './interceptors.js';

const lambdaClient = axios.create({
    baseURL: 'https://image.vanicommu.click',
    timeout: 10000,
    withCredentials: false
});

// Legacy auth is unchanged; local Keycloak grants no audience to this image service.
setupInterceptors(lambdaClient);

export default lambdaClient;
