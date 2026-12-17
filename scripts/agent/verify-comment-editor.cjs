const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');

const base = process.env.UI_BASE || 'http://localhost:3388';
const original = '\n<b>밥상</b> &lt;한 끼&gt; 🍚\n<img alt="메모">라는 표기, 닫는 글자 </textarea>';
const draft = '저장할 메모 &amp; 🥕\n<b>둘째 줄</b>';
const createdAt = '2026-12-01T12:00:00';
const author = { nickname: '작성자' };
const child = { commentId: 'child', author, content: '그대로 둘 답글', createdAt };
const parent = { commentId: 'parent', author, content: original, createdAt, replies: [child] };

async function verify(page) {
    const writes = [];
    const errors = [];
    const dialogs = [];
    page.on('pageerror', err => errors.push(err.message));
    page.on('dialog', async dialog => { dialogs.push(dialog.type()); await dialog.dismiss(); });
    await page.addInitScript(nickname => {
        localStorage.setItem('accessToken', 'fixture-only');
        localStorage.setItem('currentUser', JSON.stringify({ nickname }));
    }, author.nickname);
    await page.route('**/api/v1/posts/17', route => route.fulfill({ json: {
        postId: '17', title: '밥상 기록', author, createdAt, contentDetail: { content: '본문' },
        stats: { viewCount: 1, likeCount: 0, commentCount: 2 },
    } }));
    await page.route('**/api/v1/posts/17/comments?*', route => route.fulfill({ json: { items: [parent], hasMore: false } }));
    await page.route('**/api/v1/posts/17/comments/parent', route => {
        writes.push([route.request().method(), route.request().postDataJSON()]);
        return route.fulfill({ status: writes.length === 1 ? 500 : 200, json: {} });
    });
    await page.goto(base + '/post/17');
    const row = page.locator('#comment-list > [data-comment-id="parent"]');
    const content = row.locator(':scope > .comment-content');
    const menu = row.locator(':scope > .comment-actions');
    const reply = row.locator('[data-comment-id="child"]');
    const originalReply = await reply.elementHandle();
    await content.evaluate(el => Object.defineProperty(el, 'innerHTML', {
        set() { throw new Error('Editor must not parse HTML'); },
    }));
    const editor = content.locator('textarea');

    async function open(withKeyboard = false) {
        const toggle = menu.locator('.more-btn');
        const edit = menu.getByRole('button', { name: '수정' });
        if (withKeyboard) {
            await toggle.focus();
            await page.keyboard.press('Enter');
            await edit.waitFor({ state: 'visible' });
            await page.keyboard.press('Tab');
            assert.equal(await edit.evaluate(el => el === document.activeElement), true);
            await page.keyboard.press('Enter');
        } else {
            await toggle.click();
            await edit.click();
        }
        assert.equal(await editor.inputValue(), original);
        assert.deepEqual(await editor.evaluate(el => [el === document.activeElement,
            el.selectionStart, el.selectionEnd]), [true, original.length, original.length]);
        assert.equal(await content.locator('img, b, [onerror]').count(), 0);
    }

    await open(true);
    await editor.fill(draft);
    await content.getByRole('button', { name: '취소' }).click();
    assert.equal(await content.textContent(), original);
    assert.equal(await content.locator('*').count(), 0);
    assert.equal(writes.length, 0);

    await open();
    await editor.fill(draft);
    const save = content.getByRole('button', { name: '저장' });
    await save.click();
    await page.getByText('댓글 수정에 실패했습니다. 다시 시도해주세요.', { exact: true }).waitFor();
    assert.equal(await editor.inputValue(), draft);
    assert.equal(await row.getAttribute('data-comment-content'), original);
    await save.click();
    await page.getByText('댓글이 수정되었습니다.', { exact: true }).waitFor();
    assert.deepEqual(writes, [['PATCH', { content: draft }], ['PATCH', { content: draft }]]);
    assert.equal(await content.textContent(), draft);
    assert.equal(await content.locator('*').count(), 0);
    assert.equal(await reply.evaluate((el, previous) => el === previous, originalReply), true);
    assert.equal(await reply.locator(':scope > .comment-content').textContent(), child.content);
    assert.deepEqual(errors, []);
    assert.deepEqual(dialogs, []);
}

(async () => {
    const browser = await chromium.launch({ channel: 'msedge', headless: true });
    try {
        for (const width of [375, 1440]) {
            const page = await browser.newPage({ viewport: { width, height: 900 } });
            await verify(page);
            await page.close();
            console.log('PASS', width, 'literal text, caret, cancel, failed save and retry, reply identity');
        }
    } finally { await browser.close(); }
})().catch(err => { console.error(err); process.exitCode = 1; });
