const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { parseHTML } = require('linkedom');

const directory = path.join(__dirname, '../public/src/features/posts/pages/detail');
const read = name => fs.readFileSync(path.join(directory, name), 'utf8');

function comments(getComments = jest.fn()) {
    const { document } = parseHTML(read('post.html'));
    const context = vm.createContext({
        document, getComments, Date,
        window: { location: { pathname: '/post/17' }, authStore: { getNickname: () => null } }
    });
    // Exercise the existing browser modules without running unrelated page initialization.
    const source = name => read(name).replace(/^import .*$/gm, '').replace(/^export /gm, '');
    vm.runInContext(source('../../../../shared/utils/cursorPaging.js'), context);
    vm.runInContext(source('../../../comments/commentRenderer.js'), context);
    vm.runInContext(source('commentSection.js'), context);
    vm.runInContext(source('postDetail.js').replace(/^initPage\(\);\s*$/m, ''), context);
    return {
        document,
        render: comment => context.renderComment(comment, context.getCommentView()),
        start: page => context.setupCommentPaging(17, page),
        list: document.getElementById('comment-list'),
        status: document.getElementById('comment-status'),
        more: document.getElementById('comment-more')
    };
}

const comment = (commentId, content = `댓글 ${commentId}`, replies = []) => ({
    commentId, content, replies, status: 'ACTIVE',
    author: { nickname: `작성자 ${commentId}` }, createdAt: '2026-01-02T03:04:05Z'
});
const page = (items = [], nextCursor = null) => ({ items, nextCursor, hasMore: !!nextCursor });
const settle = () => new Promise(resolve => setImmediate(resolve));

module.exports = { comments, comment, page, settle };
