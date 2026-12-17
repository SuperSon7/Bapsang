const { readFileSync } = require('node:fs');
const path = require('node:path');
const { File } = require('node:buffer');
const { parseHTML } = require('linkedom');
const { setup } = require('./test/browser-axios.cjs');

const settle = () => new Promise(resolve => setImmediate(resolve));
const existing = { title: '기존 제목', contentDetail: { content: '기존 본문', postImageUrl: '/existing.jpg' } };

async function openEditor(mode, read = jest.fn().mockResolvedValue(existing)) {
    const editing = mode === 'edit';
    const entry = '/src/features/posts/pages/' + (editing ? 'edit/update-post' : 'create/create-post');
    const { window } = parseHTML(readFileSync(path.join(__dirname, 'public', entry + '.html'), 'utf8'));
    const { document } = window;
    const put = jest.fn().mockResolvedValue({ ok: true });
    const save = jest.fn().mockResolvedValue({ postId: 7 });
    const { adapter, load } = setup({
        document, pathname: editing ? '/post/7/edit' : '/post', fetch: put,
        globals: { setTimeout: jest.fn(), sessionStorage: { setItem: jest.fn() } },
    });
    adapter.mockImplementation(async config => {
        let data;
        if (config.url === '/uploads/presign') data = { presignedUrl: 'https://storage.test/meal', objectKey: 'meal' };
        else if (config.method === 'get') data = await read();
        else data = await save(config.method, config.url, JSON.parse(config.data));
        return { status: 200, headers: {}, config, data };
    });
    const form = document.querySelector('form');
    const field = selector => form.querySelector(selector);
    const image = field('[type=file]');
    image.files = [];
    await load(entry + '.js');
    document.dispatchEvent(new window.Event('DOMContentLoaded'));
    await settle();
    return {
        save, put, image, field, title: field('#title'), content: field('#content'), button: field('[type=submit]'),
        submit: () => form.dispatchEvent(new window.Event('submit', { cancelable: true })),
    };
}

describe.each(['create', 'edit'])('%s editor', mode => {
    test.each([
        ['title', '   ', '필수 항목을 입력해 주세요.'],
        ['content', ' \n ', '필수 항목을 입력해 주세요.'],
        ['title', '밥'.repeat(101), '100자 이내로 입력해 주세요.'],
        ['content', '국'.repeat(10001), '10000자 이내로 입력해 주세요.'],
    ])('rejects invalid %s and focuses the field', async (name, invalid, message) => {
        const f = await openEditor(mode);
        f.title.value = '제목';
        f.content.value = '본문';
        f[name].value = invalid;
        const focus = jest.spyOn(f[name], 'focus');
        f.submit();
        await settle();
        expect(focus).toHaveBeenCalledTimes(1);
        expect(f.field('#' + name + '-error').textContent).toBe(message);
        expect(f[name].value).toBe(invalid);
        expect(f.save).not.toHaveBeenCalled();
    });

    test('saves the inclusive limits once and preserves the no-photo contract', async () => {
        const f = await openEditor(mode);
        const title = '밥'.repeat(100);
        const content = '국'.repeat(10000);
        f.title.value = title;
        f.content.value = content;
        let finish;
        f.save.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
        f.submit();
        f.submit();
        await settle();
        expect(f.button.disabled).toBe(true);
        expect(f.save).toHaveBeenCalledTimes(1);
        if (mode === 'edit') {
            expect(f.save).toHaveBeenCalledWith('patch', '/posts/7', { title, content });
            expect(f.field('#current-image').src).toBe(existing.contentDetail.postImageUrl);
            expect(f.field('#current-image-section').style.display).toBe('block');
        } else {
            expect(f.save).toHaveBeenCalledWith('post', '/posts', { title, content, postImageKey: null });
        }
        finish({ postId: 7 });
        await settle();
        expect(f.button.disabled).toBe(true);
    });

    test('retains the same file and text through PUT failure, save failure and retry', async () => {
        const f = await openEditor(mode);
        const file = new File(['밥상'], 'rice.png', { type: 'image/png' });
        f.image.files = [file];
        f.title.value = '  밥상  ';
        f.content.value = ' 오늘의 레시피 ';
        f.put.mockResolvedValueOnce({ ok: false, status: 503 });
        f.save.mockRejectedValueOnce(new Error('offline'));
        for (const [attempt, message] of ['사진 업로드에 실패했어요.', '저장하지 못했어요.'].entries()) {
            f.submit();
            await settle();
            expect(f.field('.editor-status').textContent).toBe(message + ' 입력은 보존되어 있어요. 다시 시도해 주세요.');
            expect(f.image.files[0]).toBe(file);
            expect(f.title.value).toBe('  밥상  ');
            expect(f.content.value).toBe(' 오늘의 레시피 ');
            expect(f.button.disabled).toBe(false);
            expect(f.save).toHaveBeenCalledTimes(attempt);
        }
        f.submit();
        await settle();
        expect(f.save).toHaveBeenCalledTimes(2);
        expect(f.put).toHaveBeenCalledTimes(3);
        expect(f.save.mock.lastCall[2]).toEqual({
            title: mode === 'edit' ? '밥상' : f.title.value,
            content: mode === 'edit' ? '오늘의 레시피' : f.content.value,
            postImageKey: 'meal',
        });
    });
});

test('edit stays locked after initial read failure, including programmatic submit', async () => {
    const read = jest.fn().mockRejectedValue(new Error('offline'));
    const f = await openEditor('edit', read);
    expect(read).toHaveBeenCalledTimes(1);
    expect(f.button.disabled).toBe(true);
    expect(f.field('.editor-status').textContent).toBe('레시피를 불러오지 못했어요. 새로고침해 다시 시도해 주세요.');
    f.title.value = '제목';
    f.content.value = '본문';
    f.submit();
    await settle();
    expect(f.save).not.toHaveBeenCalled();
});
