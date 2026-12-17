const { readFileSync } = require('node:fs');
const path = require('node:path');
const { parseHTML } = require('linkedom');
const browserModules = require('./test/browser-modules.cjs');

const html = readFileSync(path.join(__dirname, 'public/src/features/posts/pages/detail/post.html'), 'utf8');
let renderer;
beforeAll(async () => {
    renderer = await browserModules({})('/src/features/comments/commentRenderer.js');
});
function fixture() {
    const { document } = parseHTML(html);
    return { document, view: { template: document.getElementById('comment-template'), viewerNickname: root.author.nickname } };
}
// #62 dbc90cd: first thread of post-022 and the empty page of post-021.
const { root, empty } = require('./test-support/comment-dto.json');

test.each(['ACTIVE', 'DELETED'])('keeps both reply levels under a %s parent', status => {
    const { view } = fixture();
    const parent = status === 'DELETED' ? { ...root, status, author: null } : root;
    const row = renderer.renderComment(parent, view);
    const child = row.querySelector(':scope > .reply-list > li');
    const leaf = child.querySelector(':scope > .reply-list > li');
    expect([row, child, leaf].map(el => el.dataset.commentId)).toEqual(['comment-022', 'reply-001', 'reply-002']);
    expect(row.querySelector(':scope > .comment-content').textContent)
        .toBe(status === 'DELETED' ? '삭제된 댓글입니다.' : '들깨는 언제 넣으셨어요?');
    expect(child.querySelector(':scope > .comment-actions .edit-btn')).toBeNull();
    const leafActions = leaf.querySelectorAll(':scope > .comment-actions .more-menu button');
    expect(Array.from(leafActions, button => button.textContent)).toEqual(['수정', '삭제', '신고']);
    expect(child.querySelector(':scope > .comment-content').textContent).toBe('불을 끈 뒤에 넣었어요.');
    expect(leaf.querySelector(':scope > .comment-content').textContent).toBe('그렇게 하니 향이 남네요!');
    expect(row.querySelector(':scope > .comment-actions').hasAttribute('hidden')).toBe(status === 'DELETED');
});

test('post-021 has an empty terminal comment page', () => {
    const { document, view } = fixture();
    const list = document.getElementById('comment-list');
    const status = document.getElementById('comment-status');
    renderer.renderCommentPage(list, status, empty.items, view);
    expect(list.children).toHaveLength(0);
    expect(status.textContent).toBe('첫 댓글을 남겨보세요.');
});
