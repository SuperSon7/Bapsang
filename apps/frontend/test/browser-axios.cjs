const axios = require('../public/assets/lib/axios.min.js');
const browserModules = require('./browser-modules.cjs');

function setup({ pathname = '/index', document } = {}) {
    const adapter = jest.fn(() => { throw new Error('Unexpected Axios request'); });
    const localStorage = { getItem: jest.fn().mockReturnValue(null), removeItem: jest.fn() };
    const location = { pathname, href: pathname };
    const toast = { error: jest.fn() };
    const load = browserModules({
        axios: axios.create({ adapter }), localStorage, document, window: { location, toast },
        console: { log: jest.fn(), warn: jest.fn(), error: jest.fn() },
    });
    return { load, adapter, localStorage, location, toast };
}

// Axios adapters reject non-2xx responses and attach the original request config.
function rejectNext(adapter, status, data) {
    const error = status
        ? new axios.AxiosError('Request failed with status code ' + status,
            status >= 500 ? 'ERR_BAD_RESPONSE' : 'ERR_BAD_REQUEST', undefined, undefined,
            { status, data: JSON.stringify(data), headers: {} })
        : new axios.AxiosError('Network Error', 'ERR_NETWORK');
    adapter.mockImplementationOnce(async config => {
        error.config = config;
        throw error;
    });
    return error;
}

module.exports = { setup, rejectNext };
