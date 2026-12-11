// No production feed exists for this category yet.
const RUINED_POSTS = [];

// DOM Elements
const detailWrapper = document.getElementById('detail-wrapper');
const detailImage = document.getElementById('detail-image');
const detailCategory = document.getElementById('detail-category');
const detailTitle = document.getElementById('detail-title');
const detailAuthor = document.getElementById('detail-author');
const detailLikes = document.getElementById('detail-likes');
const detailComments = document.getElementById('detail-comments');
const detailExcerpt = document.getElementById('detail-excerpt');
const detailStoryContent = document.getElementById('detail-story-content');
const flipBtn = document.getElementById('flip-btn');

/**
 * URL에서 게시글 ID 가져오기
 */
function getPostIdFromUrl() {
    const params = new URLSearchParams(window.location.search);
    return params.get('id');
}

/**
 * 게시글 데이터 가져오기
 */
function getPostById(id) {
    return RUINED_POSTS.find(post => post.id === id);
}

/**
 * 상세 페이지 렌더링
 */
function renderDetailPage() {
    const postId = getPostIdFromUrl();

    if (!postId) {
        if (window.toast) {
            window.toast.error('게시글을 찾을 수 없습니다.');
        }
        window.location.href = '/ruined';
        return;
    }

    const post = getPostById(postId);

    if (!post) {
        if (window.toast) {
            window.toast.error('존재하지 않는 게시글입니다.');
        }
        window.location.href = '/ruined';
        return;
    }

    // 데이터 채우기
    detailImage.src = post.image;
    detailImage.alt = post.title;
    detailCategory.textContent = post.category;
    detailTitle.textContent = post.title;
    detailAuthor.textContent = `by ${post.author}`;
    detailLikes.textContent = post.likes;
    detailComments.textContent = post.comments;
    detailExcerpt.textContent = post.excerpt;

    // 스토리 HTML 파싱 (개행을 <p> 태그로 변환)
    const storyParagraphs = post.story
        .trim()
        .split('\n')
        .filter(p => p.trim() !== '')
        .map(p => `<p>${p.trim()}</p>`)
        .join('');
    detailStoryContent.innerHTML = storyParagraphs;

    // 페이지 타이틀 업데이트
    document.title = `${post.title} - 밥상 뒤집기`;
}

/**
 * 플립 버튼 이벤트
 */
function setupFlipButton() {
    flipBtn.addEventListener('click', () => {
        const isFlipped = detailWrapper.classList.contains('flipped');

        if (isFlipped) {
            // 정상으로
            detailWrapper.classList.remove('flipped');
            flipBtn.querySelector('span').textContent = '다시 뒤집기';
        } else {
            // 뒤집기
            detailWrapper.classList.add('flipped');
            flipBtn.querySelector('span').textContent = '정상으로 보기';
        }
    });
}

/**
 * 초기화
 */
document.addEventListener('DOMContentLoaded', () => {
    renderDetailPage();
    setupFlipButton();

    // Lucide 아이콘 렌더링
    if (window.lucide) {
        lucide.createIcons();
    }
});
