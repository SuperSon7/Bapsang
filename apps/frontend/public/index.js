import { getPosts } from "/src/features/posts/api/postApi.js";

// Constants
const SCROLL_THRESHOLD = 0.1;
const LOADING_CLASS = 'loading';
const PAGE_SIZE = 20;

const DEFAULT_AVATAR = '/assets/images/user.png';

// State
let isLoading = false;
let hasMore = true;
let loadFailed = false;
let modalOpener;
const seenPostIds = new Set();
let currentCursor = {
    id: undefined,
    createdAt: undefined
};

// DOM Elements
const postGridContainer = document.querySelector('.post-grid-container');
const postTemplate = document.getElementById('post-item-template');
const scrollTrigger = document.getElementById('infinite-scroll-trigger');
const endMessage = document.getElementById('end-of-list-message');
const modal = document.getElementById('post-modal');
const modalClose = modal.querySelector('.modal-close');
const modalBackdrop = modal.querySelector('.modal-backdrop');
const feedStatus = document.getElementById('feed-status');
const retryButton = document.getElementById('feed-retry');
const moreButton = document.getElementById('feed-more');
moreButton.addEventListener('click', loadNextPage);
const emptyAction = document.getElementById('empty-action');
retryButton.addEventListener('click', () => { loadFailed = false; loadNextPage(); });

/**
 * 게시글 DOM 요소를 생성합니다
 * @param {Object} post - 게시글 데이터
 * @returns {DocumentFragment} 생성된 게시글 DOM 조각
 */
function createPostElement(post) {
    const postFragment = postTemplate.content.cloneNode(true);

    // 요소 탐색
    const postCardInner = postFragment.querySelector('.post-card-inner');
    const cardImage = postFragment.querySelector('.card-image');
    const viewNumber = postFragment.querySelector('.view-number');
    const categoryBadge = postFragment.querySelector('.category-badge');
    const cardTitle = postFragment.querySelector('.card-title');
    const cardExcerpt = postFragment.querySelector('.card-excerpt');
    const authorAvatar = postFragment.querySelector('.author-avatar');
    const authorName = postFragment.querySelector('.author-name');
    const likeCount = postFragment.querySelector('.like-count');
    const commentCount = postFragment.querySelector('.comment-count');

    // 데이터 채우기
    postCardInner.dataset.postId = post.postId;

    const imageUrl = post.postImageUrl || '';
    if (imageUrl) cardImage.src = imageUrl;
    else cardImage.parentElement.hidden = true;
    cardImage.alt = post.title;

    // 조회수
    viewNumber.textContent = post.stats.viewCount;

    const category = post.category || '';
    categoryBadge.textContent = category;
    categoryBadge.hidden = !category;

    // 제목
    cardTitle.textContent = post.title;

    const excerpt = post.excerpt || '';
    cardExcerpt.textContent = excerpt;
    cardExcerpt.hidden = !excerpt;

    // 작성자
    const avatarUrl = post.author.authorProfileUrl || DEFAULT_AVATAR;
    authorAvatar.src = avatarUrl;
    authorAvatar.alt = post.author.nickname;
    authorName.textContent = post.author.nickname;

    // 통계
    likeCount.textContent = post.stats.likeCount;
    commentCount.textContent = post.stats.commentCount;

    // 카드 클릭 이벤트 - 모달 열기
    postCardInner.addEventListener('click', () => {
        modalOpener = postCardInner;
        openModal(post, imageUrl, category, excerpt, avatarUrl);
    });

    return postFragment;
}

/**
 * 모달을 엽니다
 * @param {Object} post - 게시글 데이터
 * @param {string} imageUrl - 이미지 URL
 * @param {string} category - 카테고리
 * @param {string} excerpt - 본문 미리보기
 * @param {string} avatarUrl - 프로필 이미지 URL
 */
function openModal(post, imageUrl, category, excerpt, avatarUrl) {
    // 모달 데이터 채우기
    const modalImage = modal.querySelector('.modal-image');
    const modalCategory = modal.querySelector('.modal-category');
    const modalTitle = modal.querySelector('.modal-title');
    const modalAuthorAvatar = modal.querySelector('.modal-author-avatar');
    const modalAuthorName = modal.querySelector('.modal-author-name');
    const modalDate = modal.querySelector('.modal-date');
    const modalViews = modal.querySelector('.modal-views');
    const modalLikes = modal.querySelector('.modal-likes');
    const modalComments = modal.querySelector('.modal-comments');
    const modalExcerpt = modal.querySelector('.modal-excerpt');
    const modalDetailLink = modal.querySelector('.modal-detail-link');

    modalImage.parentElement.hidden = !imageUrl;
    if (imageUrl) modalImage.src = imageUrl;
    else modalImage.removeAttribute('src');
    modalImage.alt = post.title;
    modalCategory.textContent = category;
    modalCategory.hidden = !category;
    modalTitle.textContent = post.title;
    modalAuthorAvatar.src = avatarUrl;
    modalAuthorAvatar.alt = post.author.nickname;
    modalAuthorName.textContent = post.author.nickname;

    const date = new Date(post.createdAt);
    modalDate.textContent = date.toLocaleDateString();

    modalViews.textContent = post.stats.viewCount;
    modalLikes.textContent = post.stats.likeCount;
    modalComments.textContent = post.stats.commentCount;
    modalExcerpt.textContent = excerpt;
    modalExcerpt.hidden = !excerpt;
    modalDetailLink.href = `/post/${post.postId}`;

    // 모달 표시
    modal.showModal();
    modal.classList.add('active');
    document.body.style.overflow = 'hidden';

    // Lucide 아이콘 렌더링
    lucide.createIcons();
}

/**
 * 모달을 닫습니다
 */
function closeModal() {
    modal.close();
    modal.classList.remove('active');
    document.body.style.overflow = '';
    modalOpener?.focus();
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

/**
 * 다음 페이지를 불러오는 함수
 */
async function loadNextPage() {
    if (isLoading || !hasMore || loadFailed) return;

    isLoading = true;
    showLoading();
    retryButton.hidden = true;
    moreButton.hidden = true;
    feedStatus.textContent = '레시피를 불러오는 중이에요…';
    postGridContainer.setAttribute('aria-busy', 'true');

    try {
        const response = await getPosts(currentCursor.id, currentCursor.createdAt, PAGE_SIZE);
        const newPosts = response.items;
        if (response.hasMore && (!response.nextCursor?.id || !response.nextCursor?.createdAt
            || (response.nextCursor.id === currentCursor.id && response.nextCursor.createdAt === currentCursor.createdAt))) {
            throw new Error('Invalid or repeated feed cursor');
        }

        newPosts.forEach(post => {
            if (seenPostIds.has(post.postId)) return;
            const postElement = createPostElement(post);
            postGridContainer.appendChild(postElement);
            seenPostIds.add(post.postId);
        });

        // Lucide 아이콘 렌더링
        lucide.createIcons();

        hasMore = response.hasMore;

        if (hasMore) {
            currentCursor.id = response.nextCursor.id;
            currentCursor.createdAt = response.nextCursor.createdAt;
        }

        updateScrollState(!hasMore);
        const isEmpty = !postGridContainer.children.length;
        feedStatus.textContent = isEmpty ? '아직 기록된 레시피가 없어요. 첫 이야기를 남겨보세요.' : '';
        emptyAction.hidden = !isEmpty;
        endMessage.style.display = !isEmpty && !hasMore ? 'block' : 'none';
    } catch (error) {
        loadFailed = true;
        showError("게시글을 불러오는데 실패했습니다. 다시 시도해주세요.");
        console.error("다음 페이지 로딩 실패: ", error);
    } finally {
        isLoading = false;
        hideLoading();
        moreButton.hidden = !hasMore || loadFailed;
        postGridContainer.setAttribute('aria-busy', 'false');
    }
}

/**
 * 트리거 요소의 가시성에 따라 진행도를 업데이트합니다
 * @param {number} ratio - 0에서 1 사이의 가시성 비율
 */
function updateTriggerProgress(ratio) {
    if (scrollTrigger && !isLoading) {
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

        if (entry.isIntersecting && entry.intersectionRatio >= SCROLL_THRESHOLD && !isLoading) {
            loadNextPage();
        }
    };

    const observer = new IntersectionObserver(callback, option);
    observer.observe(trigger);
}

/**
 * 모달 이벤트 초기화
 */
function initModalEvents() {
    modal.addEventListener('cancel', event => { event.preventDefault(); closeModal(); });
    // 닫기 버튼 클릭
    modalClose.addEventListener('click', closeModal);

    // 배경 클릭
    modalBackdrop.addEventListener('click', closeModal);

    // ESC 키
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && modal.classList.contains('active')) {
            closeModal();
        }
    });
}

// 초기화
document.addEventListener("DOMContentLoaded", () => {
    initModalEvents();
    createObserver();
    loadNextPage();

    // Lucide 아이콘 초기 렌더링
    lucide.createIcons();
});
