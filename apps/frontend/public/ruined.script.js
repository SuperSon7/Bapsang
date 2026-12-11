// No production feed exists for this category yet.
const RUINED_POSTS = [];

// DOM Elements
const splashScreen = document.getElementById('splash-screen');
const ruinedGrid = document.getElementById('ruined-grid');
const cardTemplate = document.getElementById('ruined-card-template');

/**
 * 랜덤 로테이션 각도 생성 (-5 ~ 5)
 */
function getRandomRotation() {
    return Math.floor(Math.random() * 11) - 5; // -5 ~ 5
}

/**
 * 카드 DOM 생성
 */
function createRuinedCard(post) {
    const cardFragment = cardTemplate.content.cloneNode(true);
    const card = cardFragment.querySelector('.ruined-card');

    // 데이터 설정
    card.dataset.id = post.id;
    const rotation = getRandomRotation();
    card.dataset.rotation = rotation;
    card.style.setProperty('--rotation', rotation);

    // 요소 선택
    const cardImage = cardFragment.querySelector('.card-image');
    const cardCategory = cardFragment.querySelector('.card-category');
    const cardTitle = cardFragment.querySelector('.card-title');
    const cardAuthor = cardFragment.querySelector('.card-author');
    const likesStat = cardFragment.querySelector('.stat-item:nth-of-type(1) .stat-number');
    const commentsStat = cardFragment.querySelector('.stat-item:nth-of-type(2) .stat-number');
    const cardExcerpt = cardFragment.querySelector('.card-excerpt');
    const detailBtn = cardFragment.querySelector('.detail-btn');

    // 데이터 채우기
    cardImage.src = post.image;
    cardImage.alt = post.title;
    cardCategory.textContent = post.category;
    cardTitle.textContent = post.title;
    cardAuthor.textContent = `by ${post.author}`;
    likesStat.textContent = post.likes;
    commentsStat.textContent = post.comments;
    cardExcerpt.textContent = post.excerpt;

    // 카드 클릭 시 플립
    card.addEventListener('click', (e) => {
        // 상세보기 버튼 클릭은 제외
        if (e.target.closest('.detail-btn')) return;
        card.classList.toggle('is-flipped');
    });

    // 상세보기 버튼 클릭
    detailBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        window.location.href = `/ruined-detail?id=${post.id}`;
    });

    return cardFragment;
}

/**
 * 모든 카드 렌더링
 */
function renderCards() {
    RUINED_POSTS.forEach(post => {
        const cardElement = createRuinedCard(post);
        ruinedGrid.appendChild(cardElement);
    });

    // Lucide 아이콘 렌더링
    if (window.lucide) {
        lucide.createIcons();
    }
}

/**
 * 스플래시 스크린 제어
 */
function hideSplashScreen() {
    setTimeout(() => {
        splashScreen.classList.remove('active');
        setTimeout(() => {
            splashScreen.style.display = 'none';
        }, 500);
    }, 2500); // 2.5초 후 사라짐
}

/**
 * Chaos Scroll 효과 (선택사항)
 * 스크롤 시 카드들이 살짝 흔들림
 */
let lastScrollY = 0;
let ticking = false;

function chaosScrollEffect() {
    const cards = document.querySelectorAll('.ruined-card');
    const scrollDelta = window.scrollY - lastScrollY;

    if (Math.abs(scrollDelta) > 10) {
        cards.forEach((card, index) => {
            // 랜덤하게 일부 카드만 흔들림
            if (Math.random() > 0.7) {
                card.classList.add('chaos-shake');
                setTimeout(() => {
                    card.classList.remove('chaos-shake');
                }, 500);
            }
        });
    }

    lastScrollY = window.scrollY;
    ticking = false;
}

function onScroll() {
    if (!ticking) {
        window.requestAnimationFrame(chaosScrollEffect);
        ticking = true;
    }
}

/**
 * 초기화
 */
document.addEventListener('DOMContentLoaded', () => {
    // 스플래시 스크린 표시

    // 카드 렌더링
    renderCards();

    // Chaos Scroll 효과 비활성화
    // window.addEventListener('scroll', onScroll, { passive: true });

    // Lucide 아이콘 초기 렌더링
    if (window.lucide) {
        lucide.createIcons();
    }
});

// 더미 데이터를 전역으로 export (상세 페이지에서 사용)
