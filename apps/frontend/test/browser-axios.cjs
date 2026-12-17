const axios = require('axios/dist/browser/axios.cjs');
const browserModules = require('./browser-modules.cjs');

function setup({ pathname = '/index', search = '', document, authStore, fetch, initialToken, globals = {} } = {}) {
    const adapter = jest.fn(() => { throw new Error('Unexpected Axios request'); });
    const values = new Map();
    if (initialToken) values.set('accessToken', initialToken);
    const localStorage = {
        getItem: key => values.get(key) ?? null,
        setItem: jest.fn((key, value) => values.set(key, value)),
        removeItem: jest.fn(key => values.delete(key)),
    };
    const location = { origin: 'https://bapsang.test', pathname, search, href: pathname + search };
    const toast = { error: jest.fn(), success: jest.fn() };
    const load = browserModules({
        ...globals, URL, URLSearchParams, fetch, localStorage, document, window: { location },
        console: { log: jest.fn(), warn: jest.fn(), error: jest.fn() },
    }, {
        '/assets/lib/axios/axios.min.js': { default: axios.create({ adapter }) },
        '/auth/config.js': {}, '/src/shared/component/toast/toast.js': { toast },
        ...(authStore ? { '/src/features/auth/authStore.js': { authStore } } : {}),
    });
    return { load, adapter, localStorage, location, toast };
}

// Axios adapters reject non-2xx responses and attach the original request config.
function axiosError(status, data, config) {
    return status
        ? new axios.AxiosError('Request failed with status code ' + status,
            status >= 500 ? 'ERR_BAD_RESPONSE' : 'ERR_BAD_REQUEST', config, undefined,
            { status, data: JSON.stringify(data), headers: {} })
        : new axios.AxiosError('Network Error', 'ERR_NETWORK', config);
}

function rejectNext(adapter, status, data) {
    const error = axiosError(status, data);
    adapter.mockImplementationOnce(async config => {
        error.config = config;
        throw error;
    });
    return error;
}

module.exports = { setup, rejectNext, axiosError };
