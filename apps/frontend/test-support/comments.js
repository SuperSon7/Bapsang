const fs = require('node:fs');
const path = require('node:path');
const { parseHTML } = require('linkedom');
const browserModules = require('../test/browser-modules.cjs');

const html = fs.readFileSync(path.join(__dirname, '../public/src/features/posts/pages/detail/post.html'), 'utf8');
let document, mountComments, renderComment;
beforeEach(async () => {
    ({ document } = parseHTML(html));
    const load = browserModules({ document, window: {} }, {
        '/auth/config.js': {}, '/src/features/auth/authStore.js': { authStore: { getNickname: () => null } },
    });
    ({ mountComments } = await load('/src/features/comments/commentController.js'));
    ({ renderComment } = await load('/src/features/comments/commentRenderer.js'));
});

function comments(getComments = jest.fn()) {
    const container = document.getElementById('post-container');
    const view = { template: document.getElementById('comment-template'), viewerNickname: null };
    return {
        document,
        render: comment => renderComment(comment, view),
        start: initialPage => mountComments(container, { postId: 17, api: { getComments }, initialPage }),
        list: container.querySelector('#comment-list'),
        status: container.querySelector('#comment-status'),
        more: container.querySelector('#comment-more'),
    };
}

const comment = (commentId, content = `댓글 ${commentId}`, replies = []) => ({
    commentId, content, replies, status: 'ACTIVE',
    author: { nickname: `작성자 ${commentId}` }, createdAt: '2026-01-02T03:04:05Z'
});
const page = (items = [], nextCursor = null) => ({ items, nextCursor, hasMore: !!nextCursor });
const settle = () => new Promise(resolve => setImmediate(resolve));

module.exports = { comments, comment, page, settle };
