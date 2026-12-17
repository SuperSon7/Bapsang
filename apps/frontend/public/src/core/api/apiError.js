/**
 * @typedef {'network'|'timeout'|'auth'|'forbidden'|'notFound'|'validation'|'server'} ErrorKind
 */
export const genericApiErrorMessage = '요청을 완료하지 못했습니다.';

/**
 * @typedef {{status: number|null, code: string|null, kind: ErrorKind, message: string}} ApiErrorDetails
 */
const messages = {
    network: '서버에 연결하지 못했습니다.',
    timeout: '요청 시간이 초과되었습니다.',
    auth: '로그인이 필요합니다.',
    forbidden: '권한이 없습니다.',
    notFound: '요청한 항목을 찾을 수 없습니다.',
    validation: '입력한 내용을 확인해주세요.',
    server: genericApiErrorMessage,
};

function errorKind(status, code) {
    if (!status) return code === 'ECONNABORTED' || code === 'ETIMEDOUT' ? 'timeout' : 'network';
    if (status === 401) return 'auth';
    if (status === 403) return 'forbidden';
    if (status === 404) return 'notFound';
    if (status === 408) return 'timeout';
    return status >= 400 && status < 500 ? 'validation' : 'server';
}

/**
 * Accepts a thrown value, including an error without an Axios config or response.
 * @param {unknown} error
 * @param {Partial<Record<ErrorKind|'default', string>>} [pageMessages]
 * @returns {ApiErrorDetails}
 */
export function normalizeApiError(error, pageMessages = {}) {
    const status = error?.response?.status ?? null;
    const data = error?.response?.data;
    const code = [data?.code, data?.errorCode, error?.code]
        .find(value => typeof value === 'string' && value.length > 0) ?? null;
    const kind = errorKind(status, code);
    const message = pageMessages[kind] ?? pageMessages.default
        ?? (status === 409 ? '이미 사용 중인 값입니다.' : messages[kind]);
    return { status, code, kind, message };
}

// A failed identity check restores a session; ownership applies to subsequent API actions.
/**
 * Choose the login reason for identity restoration or a later protected action.
 * @param {Pick<ApiErrorDetails, 'code'|'status'>} details
 * @param {{restoringProfile?: boolean}} [options]
 * @returns {'unlinked'|'unavailable'|'session'|'ownership'}
 */
export function loginReasonForError({ code, status }, { restoringProfile = false } = {}) {
    if (code === 'T004') return 'unlinked';
    if (restoringProfile) return status >= 500 ? 'unavailable' : 'session';
    return code === 'E401-1' ? 'ownership' : 'session';
}
