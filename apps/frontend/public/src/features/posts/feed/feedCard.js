/**
 * @typedef {import('../api/postApi.js').PostSummary & {postImageUrl?: string|null, category?: string, excerpt?: string}} FeedPost Optional display fields are absent from the API summary.
 */

/**
 * Clone a single card for insertion in the feed.
 * @param {HTMLTemplateElement} template
 * @param {FeedPost} post
 * @returns {DocumentFragment}
 */
export function renderFeedCard(template, post) {
    const card = template.content.cloneNode(true);
    card.querySelector('.post-card-inner').dataset.postId = post.postId;
    card.querySelector('.card-title').textContent = post.title;

    const image = card.querySelector('.card-image');
    if (post.postImageUrl) image.src = post.postImageUrl;
    else image.parentElement.hidden = true;
    image.alt = post.title;

    const category = card.querySelector('.category-badge');
    category.textContent = post.category || '';
    category.hidden = !post.category;
    const excerpt = card.querySelector('.card-excerpt');
    excerpt.textContent = post.excerpt || '';
    excerpt.hidden = !post.excerpt;

    const avatar = card.querySelector('.author-avatar');
    avatar.src = post.author.authorProfileUrl || '/assets/images/user.png';
    avatar.alt = post.author.nickname;
    card.querySelector('.author-name').textContent = post.author.nickname;
    card.querySelector('.view-number').textContent = post.stats.viewCount;
    card.querySelector('.like-count').textContent = post.stats.likeCount;
    card.querySelector('.comment-count').textContent = post.stats.commentCount;
    return card;
}
