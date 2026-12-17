import { createPager } from '/src/shared/utils/cursorPaging.js';

const PAGE_SIZE = 20;
const SCROLL_THRESHOLD = 0.1;

/**
 * Start the first page and bind the more/retry controls.
 * @param {Document} root
 * @param {{getPosts: typeof import('../api/postApi.js').getPosts, renderCard: (post: import('./feedCard.js').FeedPost) => DocumentFragment, refreshIcons: () => void}} options
 * @returns {void}
 */
export function mountFeedPager(root, { getPosts, renderCard, refreshIcons }) {
    const pager = createPager();
    const seenIds = new Set();
    const grid = root.querySelector('.post-grid-container');
    const trigger = root.getElementById('infinite-scroll-trigger');
    const status = root.getElementById('feed-status');
    const emptyAction = root.getElementById('empty-action');
    const endMessage = root.getElementById('end-of-list-message');
    const retry = root.getElementById('feed-retry');
    const more = root.getElementById('feed-more');

    function appendPosts(posts) {
        for (const post of posts) {
            if (seenIds.has(post.postId)) continue;
            grid.appendChild(renderCard(post));
            seenIds.add(post.postId);
        }
        refreshIcons();
    }

    async function loadNextPage(options) {
        if (!pager.begin(options)) return;
        trigger?.classList.add('loading');
        retry.hidden = true;
        more.hidden = true;
        status.textContent = '레시피를 불러오는 중이에요…';
        grid.setAttribute('aria-busy', 'true');

        try {
            const page = await getPosts(pager.cursor?.id, pager.cursor?.createdAt, PAGE_SIZE);
            pager.accept(page, appendPosts);
            const done = pager.state === 'done';
            const empty = !grid.children.length;
            if (done && trigger) trigger.style.display = 'none';
            status.textContent = empty ? '아직 기록된 레시피가 없어요. 첫 이야기를 남겨보세요.' : '';
            emptyAction.hidden = !empty;
            endMessage.style.display = !empty && done ? 'block' : 'none';
        } catch (error) {
            pager.fail();
            status.textContent = '게시글을 불러오는데 실패했습니다. 다시 시도해주세요.';
            retry.hidden = false;
            console.error('다음 페이지 로딩 실패: ', error);
        } finally {
            trigger?.classList.remove('loading');
            more.hidden = pager.state !== 'idle';
            grid.setAttribute('aria-busy', 'false');
        }
    }

    more.addEventListener('click', () => loadNextPage());
    retry.addEventListener('click', () => loadNextPage({ retry: true }));
    if (trigger && typeof IntersectionObserver !== 'undefined') {
        const observer = new IntersectionObserver(([entry]) => {
            if (pager.state !== 'loading') {
                trigger.style.setProperty('--scroll-progress', entry.intersectionRatio * 360 + 'deg');
            }
            if (entry.isIntersecting && entry.intersectionRatio >= SCROLL_THRESHOLD) loadNextPage();
        }, { threshold: [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1] });
        observer.observe(trigger);
    }
    loadNextPage();
}
