import { getPosts } from '/src/features/posts/api/postApi.js';
import { renderFeedCard } from '/src/features/posts/feed/feedCard.js';
import { mountFeedPager } from '/src/features/posts/feed/feedPager.js';
import { mountPreviewModal } from '/src/features/posts/feed/previewModal.js';

document.addEventListener('DOMContentLoaded', () => {
    const template = document.getElementById('post-item-template');
    const openPreview = mountPreviewModal(document.getElementById('post-modal'));
    const refreshIcons = () => lucide.createIcons();

    function renderCard(post) {
        const card = renderFeedCard(template, post);
        const button = card.querySelector('.post-card-inner');
        button.addEventListener('click', () => {
            openPreview(post, button);
            refreshIcons();
        });
        return card;
    }

    mountFeedPager(document, { getPosts, renderCard, refreshIcons });
    refreshIcons();
});
