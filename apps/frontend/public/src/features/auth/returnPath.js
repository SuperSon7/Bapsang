const fallback = '/index';
const isLoginPath = path => /^\/login\/*$/i.test(path) || /\/auth\/pages\/login\//i.test(path);

/**
 * Return the same-origin pathname and query, or /index.
 * @param {unknown} value
 * @param {string} origin
 * @returns {string}
 */
export function safeReturnPath(value, origin) {
    if (typeof value !== 'string' || !/^(?:\/(?!\/)|https?:\/\/)/i.test(value)
        || /[\\\u0000-\u001f\u007f]/.test(value)) return fallback;
    try {
        const url = new URL(value, origin);
        // Validate the normalized pathname that will be assigned to location.
        if (url.origin !== origin || url.pathname.startsWith('//')
            || /^\/auth(?:\/|$)/i.test(url.pathname) || isLoginPath(url.pathname)) return fallback;
        return url.pathname + url.search;
    } catch {
        return fallback;
    }
}

/**
 * Preserve an eligible internal return path when leaving for login.
 * @param {Location} location
 * @returns {void}
 */
export function redirectToLogin(location) {
    if (isLoginPath(location.pathname)) return;
    const path = safeReturnPath(location.pathname + (location.search || ''), location.origin);
    location.href = path === fallback ? '/login' : '/login?redirect=' + encodeURIComponent(path);
}
