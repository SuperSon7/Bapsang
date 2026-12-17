const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const assert = require('node:assert/strict');

const base = process.env.UI_BASE || 'http://localhost:3388';
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a9ioAAAAASUVORK5CYII=', 'base64');
const user = { nickname: '테스트', email: 'fixture@example.invalid' };
const screens = [
    { name: 'create', path: '/post', category: 'POST_IMAGE', success: '게시글 생성 성공!' },
    { name: 'edit', path: '/post/1/edit', category: 'POST_IMAGE', success: '게시글이 수정되었습니다.' },
    { name: 'signup', path: '/signup', category: 'TEMP_PROFILE_IMAGE', success: '회원가입 성공!' },
    { name: 'profile', path: '/user/me', category: 'PROFILE_IMAGE', success: '프로필이 성공적으로 업데이트되었습니다!' },
];

async function exercise(page, screen) {
    const post = screen.category === 'POST_IMAGE';
    const signup = screen.name === 'signup';
    const edit = screen.name === 'edit';
    const presigns = [], puts = [], saves = [];
    if (!signup) await page.addInitScript(user => {
        localStorage.setItem('accessToken', 'fixture-only');
        localStorage.setItem('currentUser', JSON.stringify(user));
    }, user);
    await page.route('**/api/v1/**', route => {
        const req = route.request();
        if (req.method() !== 'GET') {
            saves.push(req.postDataJSON());
            return route.fulfill({ json: { postId: '1' } });
        }
        const data = new URL(req.url()).pathname.endsWith('/posts/1')
            ? { title: '수정 전', contentDetail: { content: '원문' }, author: user } : user;
        return route.fulfill({ json: data });
    });
    const loadingMessages = [];
    await page.route('**/uploads/presign**', async route => {
        loadingMessages.push(await page.locator('.loading-message').textContent());
        const req = route.request();
        presigns.push({ path: new URL(req.url()).pathname, ...req.postDataJSON() });
        return presigns.length === 1 ? route.fulfill({ status: 503, json: {} })
            : route.fulfill({ json: { presignedUrl: 'https://storage.test/photo', objectKey: 'fixture/photo' } });
    });
    await page.route('https://storage.test/**', async route => {
        loadingMessages.push(await page.locator('.loading-message').textContent());
        const req = route.request();
        puts.push({ method: req.method(), type: req.headers()['content-type'],
            auth: req.headers().authorization, bytes: req.postDataBuffer() });
        return route.fulfill({ status: puts.length === 1 ? 403 : 200, body: '' });
    });

    await page.goto(base + screen.path);
    if (edit) await page.waitForFunction(() => !document.querySelector('#update-btn').disabled);
    if (screen.name === 'profile') await page.waitForFunction(() => document.querySelector('#nickname').value !== '');
    const fields = post ? { title: '재시도할 레시피', content: '입력을 보존합니다' }
        : signup ? { email: user.email, nickname: '밥친구', password: 'Fixture123!', passwordConfirm: 'Fixture123!' }
            : { nickname: '밥친구' };
    for (const [id, value] of Object.entries(fields)) {
        await page.locator('#' + id).fill(value);
        await page.locator('#' + id).blur();
    }
    const input = page.locator(edit ? '#image' : '#image-input');
    const button = page.locator('form button[type="submit"]');
    for (const invalid of [
        { mimeType: 'text/plain', buffer: png, message: 'PNG, JPEG, WebP 이미지만 업로드할 수 있습니다.' },
        { mimeType: 'image/png', buffer: Buffer.alloc(10 * 1024 * 1024 + 1),
            message: '파일 크기는 10 MB를 초과할 수 없습니다.' },
    ]) {
        const warning = edit ? page.waitForEvent('dialog').then(async dialog => {
            const message = dialog.message();
            await dialog.dismiss();
            return message;
        }) : null;
        await input.setInputFiles({ name: 'invalid.png', mimeType: invalid.mimeType, buffer: invalid.buffer });
        if (edit) assert.equal(await warning, invalid.message.replace('10 MB', '10MB'));
        else await page.locator('.toast.warning .toast-message').filter({ hasText: invalid.message }).waitFor();
        await button.click();
        await page.locator('.toast.error .toast-message').filter({ hasText: invalid.message }).last().waitFor();
        await page.locator('.loading-overlay').waitFor({ state: 'detached' });
        assert.equal(await input.evaluate(el => el.files[0].name), 'invalid.png');
        for (const [id, value] of Object.entries(fields)) assert.equal(await page.locator('#' + id).inputValue(), value);
        assert.deepEqual([presigns.length, puts.length, saves.length], [0, 0, 0]);
    }
    await input.setInputFiles({ name: 'meal.png', mimeType: 'image/png', buffer: png });
    const selected = await input.evaluateHandle(el => el.files[0]);
    const failureText = edit ? ['이미지 업로드에 실패했습니다. 다시 시도해주세요.', '이미지 업로드에 실패했습니다. 다시 시도해주세요.']
        : ['이미지 업로드 준비에 실패했습니다. (파일 크기/타입 확인)', '이미지 업로드 오류, 다시 시도해 주세요.'];
    for (const [i, message] of failureText.entries()) {
        await button.click();
        const toast = page.locator('.toast-message').filter({ hasText: message }).last();
        await toast.waitFor();
        assert.equal(await toast.textContent(), message);
        await page.locator('.loading-overlay').waitFor({ state: 'detached' });
        assert.equal(presigns.length, i + 1);
        assert.equal(puts.length, i);
        assert.equal(saves.length, 0);
        for (const [id, value] of Object.entries(fields)) assert.equal(await page.locator('#' + id).inputValue(), value);
        assert.equal(await input.evaluate((el, file) => el.files[0] === file, selected), true);
        if (post) {
            const text = await page.locator('.editor-status').textContent();
            assert.equal(text, i === 0 && !edit ? '사진 업로드 준비에 실패했어요. 입력은 보존되어 있어요. 다시 시도해 주세요.'
                : '사진 업로드에 실패했어요. 입력은 보존되어 있어요. 다시 시도해 주세요.');
        }
    }
    await button.click();
    await page.locator('.toast-message').filter({ hasText: screen.success }).waitFor();
    const prepareText = post ? '이미지 업로드 준비 중...' : '프로필 이미지 업로드 준비 중...';
    const uploadText = post ? '이미지 업로드 중...' : '프로필 이미지 업로드 중...';
    assert.deepEqual(loadingMessages, [prepareText, prepareText, uploadText, prepareText, uploadText]);
    assert.equal(presigns.length, 3);
    for (const request of presigns) assert.deepEqual(request, {
        path: signup ? '/uploads/presign/temp' : '/uploads/presign', fileName: 'meal.png',
        contentType: 'image/png', fileSizeByte: png.length, category: screen.category,
    });
    assert.equal(puts.length, 2);
    for (const put of puts) assert.deepEqual(put, { method: 'PUT', type: 'image/png', auth: undefined, bytes: png });
    assert.equal(saves.length, 1);
    assert.equal(saves[0][post ? 'postImageKey' : 'profileImageKey'], 'fixture/photo');
    for (const [key, value] of Object.entries(fields)) {
        if (key !== 'passwordConfirm') assert.equal(saves[0][key], value);
    }
}

(async () => {
    const browser = await chromium.launch({ channel: 'msedge', headless: true });
    try {
        for (const width of [375, 1440]) for (const screen of screens) {
            const page = await browser.newPage({ viewport: { width, height: 900 } });
            try {
                await exercise(page, screen);
                console.log('PASS', width, screen.name, 'presign failure, PUT failure, retry and save');
            } finally { await page.close(); }
        }
    } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
