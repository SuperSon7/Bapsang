const { comments } = require('./test-support/comments');
// #62 dbc90cd: first thread of post-022 and the empty page of post-021.
const { root, empty } = require('./test-support/comment-dto.json');

test.each(['ACTIVE', 'DELETED'])('keeps both reply levels under a %s parent', status => {
    const ui = comments();
    const parent = status === 'DELETED' ? { ...root, status, author: null } : root;
    const row = ui.render(parent);
    const child = row.querySelector(':scope > .reply-list > li');
    const leaf = child.querySelector(':scope > .reply-list > li');
    expect([row, child, leaf].map(el => el.dataset.commentId)).toEqual(['comment-022', 'reply-001', 'reply-002']);
    expect(row.querySelector(':scope > .comment-content').textContent)
        .toBe(status === 'DELETED' ? '삭제된 댓글입니다.' : '들깨는 언제 넣으셨어요?');
    expect(child.querySelector(':scope > .comment-content').textContent).toBe('불을 끈 뒤에 넣었어요.');
    expect(leaf.querySelector(':scope > .comment-content').textContent).toBe('그렇게 하니 향이 남네요!');
    expect(row.querySelector(':scope > .comment-actions').hasAttribute('hidden')).toBe(status === 'DELETED');
});

test('post-021 has an empty terminal comment page', () => {
    const getComments = jest.fn();
    const ui = comments(getComments);
    ui.start(empty);
    expect(ui.list.children).toHaveLength(0);
    expect(ui.status.textContent).toBe('첫 댓글을 남겨보세요.');
    expect(ui.more.hidden).toBe(true);
    expect(getComments).not.toHaveBeenCalled();
});
