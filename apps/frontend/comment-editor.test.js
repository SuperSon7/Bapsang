const { readFileSync } = require('node:fs');
const path = require('node:path');
const { setup, rejectNext } = require('./test/browser-axios.cjs');

const html = readFileSync(path.join(__dirname, 'public/src/features/posts/pages/detail/post.html'), 'utf8');
const original = '\n<b>밥상</b> &lt; &amp; 🍚\n<img alt="메모">라는 표기, 마지막 줄 </textarea>';
const draft = '첫 줄 🥕\n<메모> &lt;두 번째 줄&gt;';

function pageDocument() {
    if (globalThis.DOMParser) return new DOMParser().parseFromString(html, 'text/html');
    const { document, HTMLTextAreaElement } = require('linkedom').parseHTML(html);
    // LinkeDOM has no selection API. The browser check exercises the real caret.
    HTMLTextAreaElement.prototype.setSelectionRange ??= () => {};
    return document;
}

async function fixture() {
    const document = pageDocument();
    const authStore = { getNickname: () => '작성자' };
    const api = setup({ pathname: '/fixture', document, authStore });
    const { mountComments } = await api.load('/src/features/comments/commentController.js');
    const commentsApi = await api.load('/src/features/comments/api/commentsApi.js');
    const comment = { author: { nickname: '작성자' }, createdAt: '2026-12-01T00:00:00' };
    const parent = { ...comment, commentId: 'parent', content: original,
        replies: [{ ...comment, commentId: 'child', content: '답글' }] };
    mountComments(document.getElementById('post-container'), {
        postId: '17', api: commentsApi, initialPage: { items: [parent], hasMore: false },
    });
    const row = document.querySelector('#comment-list > li');
    const content = row.querySelector(':scope > .comment-content');
    const reply = row.querySelector('[data-comment-id="child"]');
    Object.defineProperty(content, 'innerHTML', { set() { throw new Error('Editor must not parse HTML'); } });
    row.querySelector('.edit-btn').click();
    return { ...api, row, content, reply, editor: content.querySelector('textarea') };
}

test('editing and cancelling preserve literal comment text and the existing reply node', async () => {
    const { row, content, reply, editor, adapter } = await fixture();
    expect(editor.value).toBe(original);
    expect(content.querySelector('img, b, [onerror]')).toBeNull();
    expect(Array.from(content.querySelectorAll('button'), b => [b.type, b.textContent]))
        .toEqual([['button', '저장'], ['button', '취소']]);
    editor.value = draft;
    content.querySelector('.cancel-edit-btn').click();
    expect(content.textContent).toBe(original);
    expect(content.children).toHaveLength(0);
    expect(row.querySelector('[data-comment-id="child"]')).toBe(reply);
    expect(adapter).not.toHaveBeenCalled();
});

test('a failed save keeps the draft in the same textarea; retry updates only the parent', async () => {
    const { row, content, reply, editor, adapter, toast } = await fixture();
    rejectNext(adapter, 500, {});
    adapter.mockImplementationOnce(async config => ({ config, status: 200, headers: {}, data: {} }));
    editor.value = draft;
    const failed = new Promise(resolve => toast.error.mockImplementationOnce(resolve));
    content.querySelector('.save-edit-btn').click();
    await expect(failed).resolves.toBe('댓글 수정에 실패했습니다. 다시 시도해주세요.');
    expect(content.querySelector('textarea')).toBe(editor);
    expect(editor.value).toBe(draft);
    expect(row.dataset.commentContent).toBe(original);
    const saved = new Promise(resolve => toast.success.mockImplementationOnce(resolve));
    content.querySelector('.save-edit-btn').click();
    await expect(saved).resolves.toBe('댓글이 수정되었습니다.');
    expect(adapter).toHaveBeenCalledTimes(2);
    for (const [request] of adapter.mock.calls) {
        expect(request).toMatchObject({ method: 'patch', url: '/posts/17/comments/parent' });
        expect(JSON.parse(request.data)).toEqual({ content: draft });
    }
    expect(content.children).toHaveLength(0);
    expect(content.textContent).toBe(draft);
    expect(row.querySelector('[data-comment-id="child"]')).toBe(reply);
    expect(reply.querySelector('.comment-content').textContent).toBe('답글');
});
