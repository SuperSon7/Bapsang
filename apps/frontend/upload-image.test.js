const { setup, rejectNext } = require('./test/browser-axios.cjs');

const image = { name: 'rice.png', type: 'image/png', size: 123 };
const signed = { presignedUrl: 'https://storage.test/object', objectKey: 'fixture/rice.png' };
async function fixture() {
    const fetch = jest.fn().mockResolvedValue({ ok: true });
    const { load, adapter } = setup({ fetch });
    const { uploadImage } = await load('/src/shared/utils/uploadImage.js');
    const onStage = jest.fn();
    return { fetch, adapter, onStage, upload: (kind, file = image) => uploadImage(file, { kind, onStage }) };
}
const presign = data => async config => ({ config, status: 200, headers: {}, data });

test.each([
    ['POST_IMAGE', '/uploads/presign', 'POST_IMAGE'],
    ['PROFILE', '/uploads/presign', 'PROFILE_IMAGE'],
    ['TEMP', '/uploads/presign/temp', 'TEMP_PROFILE_IMAGE'],
])('%s uses its endpoint/category and allows exactly 10 MiB', async (kind, url, category) => {
    const f = await fixture();
    const file = { ...image, size: 10 * 1024 * 1024 };
    f.adapter.mockImplementationOnce(presign(signed));
    await expect(f.upload(kind, file)).resolves.toBe(signed.objectKey);
    const [[request]] = f.adapter.mock.calls;
    expect(request).toMatchObject({ method: 'post', url });
    expect(JSON.parse(request.data)).toEqual({ fileName: file.name, contentType: file.type, fileSizeByte: file.size, category });
    expect(f.fetch).toHaveBeenCalledTimes(1);
    expect(f.fetch).toHaveBeenCalledWith(signed.presignedUrl, {
        method: 'PUT', headers: { 'Content-Type': file.type }, body: file,
    });
    expect(f.onStage.mock.calls).toEqual([['prepare'], ['upload']]);
});

test.each([
    ['POST_IMAGE', { size: 10 * 1024 * 1024 + 1 }, 'IMAGE_SIZE'],
    ['PROFILE', { size: 10 * 1024 * 1024 + 1 }, 'IMAGE_SIZE'],
    ['TEMP', { size: 10 * 1024 * 1024 + 1 }, 'IMAGE_SIZE'],
    ['POST_IMAGE', { type: 'text/plain' }, 'IMAGE_TYPE'],
    ['TEMP', { type: '' }, 'IMAGE_TYPE'],
])('invalid %s file is rejected before any network call', async (kind, override, code) => {
    const f = await fixture();
    await expect(f.upload(kind, { ...image, ...override })).rejects.toMatchObject({ stage: 'validate', kind: 'validation', code });
    expect(f.adapter).not.toHaveBeenCalled();
    expect(f.fetch).not.toHaveBeenCalled();
    expect(f.onStage).not.toHaveBeenCalled();
});

test('presign timeout retains its normalized classification and never starts PUT', async () => {
    const f = await fixture();
    const error = rejectNext(f.adapter);
    error.code = 'ETIMEDOUT';
    await expect(f.upload('TEMP')).rejects.toMatchObject({ stage: 'prepare', kind: 'timeout', code: 'ETIMEDOUT' });
    expect(f.fetch).not.toHaveBeenCalled();
});

test('incomplete presign result never starts PUT', async () => {
    const f = await fixture();
    f.adapter.mockImplementationOnce(presign({ presignedUrl: signed.presignedUrl }));
    await expect(f.upload('PROFILE')).rejects.toMatchObject({ stage: 'prepare', kind: 'server' });
    expect(f.fetch).not.toHaveBeenCalled();
});

test.each([[403, 'forbidden'], [null, 'network']])('PUT failure %s carries its own stage', async (status, kind) => {
    const f = await fixture();
    f.adapter.mockImplementationOnce(presign(signed));
    if (status) f.fetch.mockResolvedValueOnce({ ok: false, status });
    else f.fetch.mockRejectedValueOnce(new TypeError('unavailable'));
    await expect(f.upload('PROFILE')).rejects.toMatchObject({ stage: 'upload', status, kind });
});

test.each(['image/jpeg', 'image/jpg', 'image/webp'])('preserves the declared %s type on both requests', async type => {
    const f = await fixture();
    const file = { name: 'meal', type, size: 10 };
    f.adapter.mockImplementationOnce(presign(signed));
    await expect(f.upload('POST_IMAGE', file)).resolves.toBe(signed.objectKey);
    expect(JSON.parse(f.adapter.mock.calls[0][0].data).contentType).toBe(type);
    expect(f.fetch.mock.calls[0][1].headers).toEqual({ 'Content-Type': type });
});
