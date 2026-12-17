import { mountPreviewModal } from '/src/features/posts/feed/previewModal.js';
import { renderFeedCard } from '/src/features/posts/feed/feedCard.js';
import { createPager } from '/src/shared/utils/cursorPaging.js';
import { getPosts } from "/src/features/posts/api/postApi.js";

// Constants
const SCROLL_THRESHOLD = 0.1;
const LOADING_CLASS = 'loading';
const PAGE_SIZE = 20;

// State
const pager = createPager();
const seenPostIds = new Set();

// DOM Elements
const postGridContainer = document.querySelector('.post-grid-container');
const postTemplate = document.getElementById('post-item-template');
const scrollTrigger = document.getElementById('infinite-scroll-trigger');
const endMessage = document.getElementById('end-of-list-message');
const openPreview = mountPreviewModal(document.getElementById('post-modal'));
const feedStatus = document.getElementById('feed-status');
const retryButton = document.getElementById('feed-retry');
const moreButton = document.getElementById('feed-more');
moreButton.addEventListener('click', () => loadNextPage());
const emptyAction = document.getElementById('empty-action');
retryButton.addEventListener('click', () => loadNextPage({ retry: true }));

function createPostElement(post) {
    const card = renderFeedCard(postTemplate, post);
    const opener = card.querySelector('.post-card-inner');
    opener.addEventListener('click', () => {
        openPreview(post, opener);
        lucide.createIcons();
    });
    return card;
}

/**
 * 스크롤 상태 UI를 업데이트합니다
 * @param {boolean} reachedEnd - 마지막 페이지 도달 여부
 */
function updateScrollState(reachedEnd) {
    if (reachedEnd) {
        if (endMessage) {
            endMessage.style.display = 'block';
        }

        if (scrollTrigger) {
            scrollTrigger.style.display = 'none';
        }
    }
}

/**
 * 로딩 인디케이터를 표시합니다
 */
function showLoading() {
    if (scrollTrigger) {
        scrollTrigger.classList.add(LOADING_CLASS);
    }
}

/**
 * 로딩 인디케이터를 숨깁니다
 */
function hideLoading() {
    if (scrollTrigger) {
        scrollTrigger.classList.remove(LOADING_CLASS);
    }
}

/**
 * 에러 메시지를 사용자에게 표시합니다
 * @param {string} message - 표시할 에러 메시지
 */
function showError(message) {
    feedStatus.textContent = message;
    retryButton.hidden = false;
}

function appendPosts(posts) {
    for (const post of posts) {
        if (seenPostIds.has(post.postId)) continue;
        postGridContainer.appendChild(createPostElement(post));
        seenPostIds.add(post.postId);
    }
    lucide.createIcons();
}

/**
 * 다음 페이지를 불러오는 함수
 */
async function loadNextPage(options) {
    if (!pager.begin(options)) return;
    showLoading();
    retryButton.hidden = true;
    moreButton.hidden = true;
    feedStatus.textContent = '레시피를 불러오는 중이에요…';
    postGridContainer.setAttribute('aria-busy', 'true');

    try {
        const response = await getPosts(pager.cursor?.id, pager.cursor?.createdAt, PAGE_SIZE);
        pager.accept(response, appendPosts);
        const done = pager.state === 'done';
        updateScrollState(done);
        const isEmpty = !postGridContainer.children.length;
        feedStatus.textContent = isEmpty ? '아직 기록된 레시피가 없어요. 첫 이야기를 남겨보세요.' : '';
        emptyAction.hidden = !isEmpty;
        endMessage.style.display = !isEmpty && done ? 'block' : 'none';
    } catch (error) {
        pager.fail();
        showError("게시글을 불러오는데 실패했습니다. 다시 시도해주세요.");
        console.error("다음 페이지 로딩 실패: ", error);
    } finally {
        hideLoading();
        moreButton.hidden = pager.state !== 'idle';
        postGridContainer.setAttribute('aria-busy', 'false');
    }
}

/**
 * 트리거 요소의 가시성에 따라 진행도를 업데이트합니다
 * @param {number} ratio - 0에서 1 사이의 가시성 비율
 */
function updateTriggerProgress(ratio) {
    if (scrollTrigger && pager.state !== 'loading') {
        const rotation = ratio * 360;
        scrollTrigger.style.setProperty('--scroll-progress', rotation + 'deg');
    }
}

/**
 * IntersectionObserver를 생성하여 무한 스크롤을 설정합니다
 */
function createObserver() {
    const trigger = document.getElementById('infinite-scroll-trigger');

    if (!trigger) {
        console.error("스크롤 trigger요소를 찾을 수 없음");
        return;
    }

    const option = {
        root: null,
        threshold: [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1.0]
    };

    const callback = (entries) => {
        const entry = entries[0];

        updateTriggerProgress(entry.intersectionRatio);

        if (entry.isIntersecting && entry.intersectionRatio >= SCROLL_THRESHOLD) {
            loadNextPage();
        }
    };

    const observer = new IntersectionObserver(callback, option);
    observer.observe(trigger);
}

// 초기화
document.addEventListener("DOMContentLoaded", () => {
    createObserver();
    loadNextPage();

    // Lucide 아이콘 초기 렌더링
    lucide.createIcons();
});
