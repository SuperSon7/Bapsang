// Treat the server's timestamp and ID as an opaque pair, including microseconds.
/**
 * Reject missing or repeated cursors when the server signals another page.
 * @param {{hasMore?: boolean, nextCursor?: import('../../core/api/api.js').Cursor|null}} page
 * @param {import('../../core/api/api.js').Cursor|null} [previous]
 * @returns {import('../../core/api/api.js').Cursor|null}
 */
export function nextPageCursor(page, previous) {
    if (!page.hasMore) return null;
    const next = page.nextCursor;
    if (!next?.id || !next.createdAt) throw new Error('Missing page cursor');
    if (next.id === previous?.id && next.createdAt === previous.createdAt) {
        throw new Error('Repeated page cursor');
    }
    return next;
}

/**
 * @template T
 * @typedef {object} Pager
 * @property {'idle'|'loading'|'error'|'done'} state Read-only.
 * @property {import('../../core/api/api.js').Cursor|null|undefined} cursor Undefined before the first accepted page; null at the end.
 * @property {(options?: {retry?: boolean}) => boolean} begin
 * @property {(page: import('../../core/api/api.js').SliceResponse<T>|{items: []}, appendItems: (items: T[]) => void) => void} accept
 * @property {() => void} fail
 */

/**
 * @template T
 * @returns {Pager<T>}
 */
export function createPager() {
    let state = 'idle';
    let cursor;
    return {
        get state() { return state; },
        get cursor() { return cursor; },
        begin({ retry = false } = {}) {
            if (state !== 'idle' && !(state === 'error' && retry)) return false;
            state = 'loading';
            return true;
        },
        accept(page, appendItems) {
            const next = nextPageCursor(page, cursor);
            appendItems(page.items);
            cursor = next;
            state = next ? 'idle' : 'done';
        },
        fail() { state = 'error'; },
    };
}
