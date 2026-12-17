const browserModules = require('./test/browser-modules.cjs');

let normalizeApiError;
beforeAll(async () => {
    ({ normalizeApiError } = await browserModules({})('/src/core/api/apiError.js'));
});

test.each([
    [undefined, 'ERR_NETWORK', 'network', '서버에 연결하지 못했습니다.'],
    [undefined, 'ECONNABORTED', 'timeout', '요청 시간이 초과되었습니다.'],
    [undefined, 'ETIMEDOUT', 'timeout', '요청 시간이 초과되었습니다.'],
    [400, 'E400-1', 'validation', '입력한 내용을 확인해주세요.'],
    ...['T001', 'T002', 'T003', 'T004', 'E401-1'].map(code => [401, code, 'auth', '로그인이 필요합니다.']),
    [403, null, 'forbidden', '권한이 없습니다.'],
    [404, null, 'notFound', '요청한 항목을 찾을 수 없습니다.'],
    [409, null, 'validation', '이미 사용 중인 값입니다.'],
    [500, null, 'server', '요청을 완료하지 못했습니다.'],
    [503, null, 'server', '요청을 완료하지 못했습니다.'],
])('normalizes status %s and code %s without a request config', (status, code, kind, message) => {
    const error = status ? { response: { status, data: { code, message: 'internal detail' } } } : { code };
    expect(normalizeApiError(error)).toEqual({ status: status ?? null, code, kind, message });
});

test('preserves the MVC errorCode without exposing the request or raw server message', () => {
    const error = {
        config: { headers: { Authorization: 'fixture-only' } },
        code: 'ERR_BAD_REQUEST',
        response: { status: 401, data: { errorCode: 'E401-1', message: 'internal detail' } },
    };
    expect(normalizeApiError(error)).toEqual({
        status: 401, code: 'E401-1', kind: 'auth', message: '로그인이 필요합니다.',
    });
});
