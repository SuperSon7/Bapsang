/**
 * Bind dismissal; the returned opener restores focus to its card on close.
 * @param {HTMLDialogElement} dialog
 * @returns {(post: import('./feedCard.js').FeedPost, cardButton: HTMLElement) => void}
 */
export function mountPreviewModal(dialog) {
    const closeButton = dialog.querySelector('.modal-close');
    const body = dialog.ownerDocument.body;
    let opener;

    function close() {
        dialog.close();
        dialog.classList.remove('active');
        body.style.overflow = '';
        opener?.focus();
        opener = null;
    }

    closeButton.addEventListener('click', close);
    dialog.querySelector('.modal-backdrop').addEventListener('click', close);
    dialog.addEventListener('cancel', event => {
        event.preventDefault();
        close();
    });

    return function openPreview(post, cardButton) {
        const image = dialog.querySelector('.modal-image');
        image.parentElement.hidden = !post.postImageUrl;
        if (post.postImageUrl) image.src = post.postImageUrl;
        else image.removeAttribute('src');
        image.alt = post.title;

        const category = dialog.querySelector('.modal-category');
        category.textContent = post.category || '';
        category.hidden = !post.category;
        const excerpt = dialog.querySelector('.modal-excerpt');
        excerpt.textContent = post.excerpt || '';
        excerpt.hidden = !post.excerpt;

        const avatar = dialog.querySelector('.modal-author-avatar');
        avatar.src = post.author.authorProfileUrl || '/assets/images/user.png';
        avatar.alt = post.author.nickname;
        dialog.querySelector('.modal-title').textContent = post.title;
        dialog.querySelector('.modal-author-name').textContent = post.author.nickname;
        dialog.querySelector('.modal-date').textContent = new Date(post.createdAt).toLocaleDateString();
        dialog.querySelector('.modal-views').textContent = post.stats.viewCount;
        dialog.querySelector('.modal-likes').textContent = post.stats.likeCount;
        dialog.querySelector('.modal-comments').textContent = post.stats.commentCount;
        dialog.querySelector('.modal-detail-link').href = `/post/${post.postId}`;

        opener = cardButton;
        dialog.showModal();
        dialog.classList.add('active');
        body.style.overflow = 'hidden';
        closeButton.focus();
    };
}
