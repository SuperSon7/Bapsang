/**
 * @typedef {{template: HTMLTemplateElement, viewerNickname: string|null|undefined}} CommentView
 */

/**
 * Build a detached row and all of its replies.
 * @param {import('./api/commentsApi.js').CommentNode} comment
 * @param {CommentView} view
 * @returns {HTMLLIElement}
 */
export function renderComment(comment, view) {
    const { template, viewerNickname } = view;
    const clone = template.content.cloneNode(true);
    const row = clone.querySelector('li');
    const deleted = comment.status === 'DELETED' || !comment.author;
    const nickname = deleted ? '삭제된 댓글' : comment.author.nickname;
    row.dataset.commentId = comment.commentId;
    row.dataset.authorNickname = deleted ? '' : nickname;
    row.dataset.commentContent = comment.content;
    clone.getElementById('author-nickname').textContent = nickname;
    clone.getElementById('comment-content').textContent = deleted ? '삭제된 댓글입니다.' : comment.content;

    if (comment.author?.authorProfileImageUrl) {
        clone.querySelector('.comment-author img').src = comment.author.authorProfileImageUrl;
    }
    const date = clone.querySelector('.comment-date');
    date.textContent = new Date(comment.createdAt).toLocaleString();
    date.dateTime = comment.createdAt;

    if (deleted) clone.querySelector('.comment-actions').hidden = true;
    if (!deleted && viewerNickname && viewerNickname === nickname) {
        const menu = clone.querySelector('.more-menu');
        const actions = template.ownerDocument.createDocumentFragment();
        for (const [action, label] of [['edit-btn', '수정'], ['delete-btn', '삭제']]) {
            const item = template.ownerDocument.createElement('li');
            const button = template.ownerDocument.createElement('button');
            button.type = 'button';
            button.className = action;
            button.textContent = label;
            item.append(button);
            actions.append(item);
        }
        menu.prepend(actions);
    }
    const replies = clone.querySelector('.reply-list');
    for (const reply of comment.replies || []) replies.append(renderComment(reply, view));
    return row;
}

// The list read and the POST response can deliver the same root in either order.
/**
 * Insert a root once even when a create response overlaps paging.
 * @param {HTMLElement} list
 * @param {import('./api/commentsApi.js').CommentNode} comment
 * @param {CommentView} view
 * @param {{newest?: boolean}} [options]
 * @returns {void}
 */
export function insertRootComment(list, comment, view, { newest = false } = {}) {
    if (Array.from(list.children).some(row => row.dataset.commentId === String(comment.commentId))) return;
    const row = renderComment(comment, view);
    if (newest) list.prepend(row);
    else list.append(row);
}

/**
 * Append roots and update the empty-list message.
 * @param {HTMLElement} list
 * @param {HTMLElement} status
 * @param {import('./api/commentsApi.js').CommentNode[]} items
 * @param {CommentView} view
 * @returns {void}
 */
export function renderCommentPage(list, status, items, view) {
    for (const comment of items) insertRootComment(list, comment, view);
    status.textContent = list.children.length ? '' : '첫 댓글을 남겨보세요.';
}
