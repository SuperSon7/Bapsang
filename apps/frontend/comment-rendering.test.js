const { comments, comment, page } = require('./test-support/comments');

test('flat comments show their content, author and creation time in response order', () => {
    const ui = comments();
    const first = comment(1, '오늘의 밥상 🍚');
    ui.start(page([first, comment(2, '두 번째 댓글')]));
    expect(ui.list.children).toHaveLength(2);
    const row = ui.list.children[0];
    expect(row.textContent).toContain(first.content);
    expect(row.textContent).toContain(first.author.nickname);
    expect(row.querySelector('time').textContent).toBe(new Date(first.createdAt).toLocaleString());
    expect(row.querySelector('time').dateTime).toBe(first.createdAt);
    expect(ui.list.children[1].textContent).toContain('두 번째 댓글');
});

test('replies stay beneath their own parent, including a second reply level', () => {
    const ui = comments();
    ui.start(page([comment(1, '부모', [comment(2, '답글', [comment(3, '손자 답글')])]), comment(4)]));
    expect(ui.list.children).toHaveLength(2);
    const replies = ui.list.children[0].querySelector('ul.reply-list');
    expect(replies.children).toHaveLength(1);
    expect(replies.children[0].dataset.commentId).toBe('2');
    const nested = replies.children[0].querySelector('ul.reply-list');
    expect(nested.children).toHaveLength(1);
    expect(nested.children[0].textContent).toContain('손자 답글');
    expect(ui.list.children[1].querySelector('ul.reply-list').children).toHaveLength(0);
});

test('a deleted parent with a null author preserves its visible replies', () => {
    const ui = comments();
    ui.start(page([{ ...comment(1, '지워진 원문', [comment(2, '남아 있는 답글')]), author: null, status: 'DELETED' }]));
    expect(ui.list.textContent).toContain('삭제된 댓글입니다.');
    expect(ui.list.textContent).not.toContain('지워진 원문');
    expect(ui.list.querySelector('ul.reply-list').textContent).toContain('남아 있는 답글');
});

test('an empty response shows the empty status and hides pagination', () => {
    const ui = comments();
    ui.start(page());
    expect(ui.list.children).toHaveLength(0);
    expect(ui.status.getAttribute('role')).toBe('status');
    expect(ui.status.textContent).toBe('첫 댓글을 남겨보세요.');
    expect(ui.more.hidden).toBe(true);
});
