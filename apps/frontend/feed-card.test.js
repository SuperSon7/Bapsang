const { readFileSync } = require('node:fs');
const path = require('node:path');
const { parseHTML } = require('linkedom');
const browserModules = require('./test/browser-modules.cjs');

const html = readFileSync(path.join(__dirname, 'public/index.html'), 'utf8');
// listPosts().items[1] from #62 (dbc90cd); the summary omits the detail image.
const post = {
    postId: 'post-021', title: '사진 찍기 전에 먹은 간장비빔밥', createdAt: '2026-12-01T08:21:00.000000',
    author: { nickname: '누룽지언니', authorProfileUrl: null },
    stats: { likeCount: 0, commentCount: 0, viewCount: 1 },
};

let renderFeedCard;
beforeAll(async () => {
    ({ renderFeedCard } = await browserModules({})('/src/features/posts/feed/feedCard.js'));
});

function render(dto) {
    const { document } = parseHTML(html);
    return renderFeedCard(document.getElementById('post-item-template'), dto);
}

test('renders summary fields without a photo, category or excerpt', () => {
    const card = render(post);
    expect(card.querySelector('.post-card-inner').dataset.postId).toBe(post.postId);
    expect(card.querySelector('.card-title').textContent).toBe(post.title);
    expect(card.querySelector('.card-image-wrapper').hidden).toBe(true);
    expect(card.querySelector('.category-badge').hidden).toBe(true);
    expect(card.querySelector('.card-excerpt').hidden).toBe(true);
    expect(card.querySelector('.view-number').textContent).toBe('1');
    expect(card.querySelector('.author-name').textContent).toBe(post.author.nickname);
    expect(card.querySelector('.author-avatar').getAttribute('src')).toBe('/assets/images/user.png');
});

test('keeps a long title intact and displays the supplied photo and counts', () => {
    const title = '가족과 함께 지은 밥상 '.repeat(8);
    const card = render({ ...post, title, postImageUrl: '/fixture.jpg', stats: { ...post.stats, viewCount: 12004 } });
    expect(card.querySelector('.card-title').textContent).toBe(title);
    expect(card.querySelector('.card-image-wrapper').hidden).toBe(false);
    expect(card.querySelector('.card-image').getAttribute('src')).toBe('/fixture.jpg');
    expect(card.querySelector('.card-image').alt).toBe(title);
    expect(card.querySelector('.view-number').textContent).toBe('12004');
});
