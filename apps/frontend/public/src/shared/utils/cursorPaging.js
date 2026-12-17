// Treat the server's timestamp and ID as an opaque pair, including microseconds.
export function nextPageCursor(page, previous) {
    if (!page.hasMore) return null;
    const next = page.nextCursor;
    if (!next?.id || !next.createdAt) throw new Error('Missing page cursor');
    if (next.id === previous?.id && next.createdAt === previous.createdAt) {
        throw new Error('Repeated page cursor');
    }
    return next;
}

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
