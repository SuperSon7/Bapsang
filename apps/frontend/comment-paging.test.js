const { comments, comment, page, settle } = require('./test-support/comments');

test('next page forwards the raw cursor and appends without replacing existing rows', async () => {
    const cursor = { id: 10, createdAt: '2026-01-02T03:04:05.123456' };
    const getComments = jest.fn().mockResolvedValue(page([comment(10), comment(11)]));
    const ui = comments(getComments);
    ui.start(page([comment(10)], cursor));
    const original = ui.list.children[0];
    ui.more.click();
    await settle();
    expect(getComments).toHaveBeenCalledTimes(1);
    expect(getComments).toHaveBeenCalledWith(17, cursor.id, cursor.createdAt, 20);
    expect(Array.from(ui.list.children, row => row.dataset.commentId)).toEqual(['10', '11']);
    expect(ui.list.children[0]).toBe(original);
    expect(ui.more.hidden).toBe(true);
    expect(ui.status.textContent).toBe('');
});

test('initial failure shows an accessible error and retry recovers the list', async () => {
    const getComments = jest.fn().mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce(page([comment(1)]));
    const ui = comments(getComments);
    ui.start();
    await settle();
    expect(ui.list.children).toHaveLength(0);
    expect(ui.status.getAttribute('role')).toBe('status');
    expect(ui.status.textContent).toBe('댓글을 불러오지 못했어요. 다시 시도해 주세요.');
    expect(ui.more.hidden).toBe(false);
    expect(ui.more.disabled).toBe(false);
    expect(ui.more.textContent).toBe('댓글 다시 불러오기');
    ui.more.click();
    await settle();
    expect(getComments).toHaveBeenCalledTimes(2);
    expect(getComments).toHaveBeenLastCalledWith(17, undefined, undefined, 20);
    expect(ui.list.children).toHaveLength(1);
    expect(ui.status.textContent).toBe('');
});

test('a failed next page preserves rows and retries the same cursor', async () => {
    const cursor = { id: 1, createdAt: '2026-01-02T03:04:05.123456' };
    let rejectRequest;
    const getComments = jest.fn().mockImplementationOnce(() => new Promise((resolve, reject) => { rejectRequest = reject; }))
        .mockResolvedValueOnce(page([comment(2)]));
    const ui = comments(getComments);
    ui.start(page([comment(1)], cursor));
    ui.more.click();
    ui.more.click();
    expect(getComments).toHaveBeenCalledTimes(1);
    expect(ui.more.disabled).toBe(true);
    rejectRequest(new Error('offline'));
    await settle();
    expect(ui.list.children).toHaveLength(1);
    expect(ui.list.textContent).toContain('댓글 1');
    expect(ui.status.textContent).toContain('불러오지 못했어요');
    ui.more.click();
    await settle();
    expect(getComments.mock.calls).toEqual([[17, 1, cursor.createdAt, 20], [17, 1, cursor.createdAt, 20]]);
    expect(Array.from(ui.list.children, row => row.dataset.commentId)).toEqual(['1', '2']);
});

test.each([{ items: [] }, { items: [comment(7)] }])('retry preserves an already visible row without duplicates: $items', async ({ items }) => {
    const getComments = jest.fn().mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce(page(items));
    const ui = comments(getComments);
    ui.start();
    await settle();
    const existing = ui.render(comment(7));
    ui.list.append(existing);
    ui.more.click();
    await settle();
    expect(ui.list.children).toHaveLength(1);
    expect(ui.list.children[0]).toBe(existing);
    expect(ui.status.textContent).toBe('');
    expect(ui.more.hidden).toBe(true);
});

test('a hidden more button cannot fetch after the empty terminal page', async () => {
    const getComments = jest.fn().mockResolvedValue(page());
    const ui = comments(getComments);
    ui.start();
    await settle();
    ui.more.click();
    await settle();
    expect(getComments).toHaveBeenCalledTimes(1);
    expect(ui.status.textContent).toBe('첫 댓글을 남겨보세요.');
});
