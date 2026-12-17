import { normalizeApiError } from '/src/core/api/apiError.js';
import { logout } from "/src/features/auth/api/authApi.js";
import { getUser } from "/src/features/user/api/userApi.js";
import { requireLogin } from '/src/features/auth/protectedAction.js';
import { localAuthEnabled, authReady, authSession, isAuthenticated } from '/src/features/auth/authSession.js';

fetchLayoutAndInitialize();

async function fetchLayoutAndInitialize() {
    try {
        const response = await fetch('/src/shared/component/layout.html');
        if (!response.ok) throw new Error('Failed to fetch layout.html');
        const doc = new DOMParser().parseFromString(await response.text(), 'text/html');
        const header = doc.querySelector('#layout-header header');
        const footer = doc.querySelector('#layout-footer footer');
        if (!header?.querySelector('nav a[href]') || !footer?.textContent.trim()) {
            throw new Error('Incomplete layout.html');
        }

        document.getElementById('header-placeholder').replaceChildren(header);
        document.getElementById('footer-placeholder').replaceChildren(footer);
    } catch (error) {
        console.error('Failed to load layout:', error);
        document.getElementById('header-placeholder').innerHTML = `
            <nav aria-label="기본 메뉴">
                <p role="status">공통 메뉴를 불러오지 못했어요.</p>
                <a href="/">홈</a> · <a href="/login">로그인</a>
            </nav>`;
        setupEventListeners();
        return;
    }
    initializeLayoutFunctionality();
}

function initializeLayoutFunctionality() {
    if (localAuthEnabled) document.querySelector('a[href="/signup"]')?.remove();
    if (localAuthEnabled) document.querySelector('a[href="/password"]')?.remove();
    // Render any icons that were just injected
    if (window.lucide) {
        lucide.createIcons();
    }

    // Set up all event listeners
    setupEventListeners();

    // Handle UI state based on authentication
    handleAuthUIState();
}

async function handleAuthUIState() {
    await window.authStore?.ready;
    const loggedInView = document.getElementById('logged-in-view');
    const loggedOutView = document.getElementById('logged-out-view');
    const currentPath = window.location.pathname;

    if (!loggedInView || !loggedOutView) {
        console.warn('Auth view containers not found.');
        return;
    }

    // Special handling for login/signup pages: always hide right-side nav
    const isLoginPage =
        currentPath === '/auth/callback' ||
        currentPath === '/login' ||
        currentPath.includes('/auth/pages/login/');

    const isSignupPage =
        currentPath === '/signup' ||
        currentPath.includes('/auth/pages/signup/');

    const isAuthPage = isLoginPage || isSignupPage;

    if (isAuthPage) {
        if (loggedInView) loggedInView.remove();
        if (loggedOutView) loggedOutView.remove();
        return;
    }

    // Normal handling for other pages based on authentication status

    if (window.authStore && isAuthenticated()) {
        loggedInView.style.display = 'flex';
        loggedOutView.style.display = 'none';
        await loadUserProfile();
    } else {
        loggedInView.style.display = 'none';
        loggedOutView.style.display = 'flex';
    }
}

async function loadUserProfile() {
    try {
        let user = window.authStore.getUser();
        if (!user) {
            console.log('Fetching user from server...');
            user = await getUser();
            console.log('User data from server:', user);
            window.authStore.setUser(user);
        }

        const profileImageUrl = window.authStore.getProfileImageUrl();
        const userImageElem = document.getElementById('user-menu-image');

        if (userImageElem) {
            if (profileImageUrl) {
                userImageElem.src = profileImageUrl;
            } else {
                userImageElem.src = '/assets/images/user.png';
            }
        }
    } catch (error) {
        if (localAuthEnabled) return; // Local interceptor owns the reason and redirect.
        console.error('Failed to load user profile:', error);
        if (normalizeApiError(error).kind === 'auth') {
            console.log('Token expired. Clearing auth and redirecting to login.');
            window.authStore.clearAuth();
            window.location.href = '/login';
        }
    }
}

function setupEventListeners() {
    document.addEventListener('click', async event => {
        const writeLink = event.target.closest('a[href="/post"]');
        if (!writeLink) return;
        event.preventDefault();
        if (await requireLogin('글쓰기', { returnPath: '/post' })) location.href = '/post';
    });
    const userMenuTrigger = document.getElementById('user-menu-trigger');
    const userDropdown = document.getElementById('user-dropdown');
    const backButton = document.getElementById('back-button');
    const loginLink = document.querySelector('.login-link');
    if (loginLink) {
        loginLink.href = `/login?redirect=${encodeURIComponent(location.pathname + location.search + location.hash)}`;
    }
    const setMenuOpen = (open) => {
        userDropdown?.classList.toggle('show', open);
        userMenuTrigger?.setAttribute('aria-expanded', String(open));
    };
    document.addEventListener('keydown', (event) => {
        if (event.key === 'Escape' && userDropdown?.classList.contains('show')) {
            setMenuOpen(false);
            userMenuTrigger.focus();
        }
    });
    document.addEventListener('focusin', (event) => {
        if (!event.target.closest('#user-menu')) setMenuOpen(false);
    });

    // Hide back button on main page
    if (backButton && (window.location.pathname === '/' || window.location.pathname === '/index')) {
        backButton.style.display = 'none';
    }

    // Use a single, delegated event listener for clicks on the document
    document.addEventListener('click', (event) => {
        const logoutBtn = event.target.closest('#logout-button');
        if (logoutBtn) {
            event.preventDefault();
            handleLogout();
            return;
        }

        // Handle user dropdown toggle
        if (userMenuTrigger && userDropdown) {
            if (userMenuTrigger.contains(event.target)) {
                setMenuOpen(!userDropdown.classList.contains('show'));
            } else if (!userDropdown.contains(event.target)) {
                setMenuOpen(false);
            }
        }
    });
}

async function handleLogout() {
    if (window.toast && window.toast.confirm) {
        const confirmed = await window.toast.confirm(
            "로그아웃",
            "정말 로그아웃하시겠습니까?",
            { confirmText: "로그아웃", cancelText: "취소" }
        );

        if (confirmed) {
            if (localAuthEnabled) { await authReady; await authSession.logout(); window.authStore.clearAuth(); return; }
            logout().catch(error => console.error('Server logout failed:', error));
            window.authStore.clearAuth();
            window.toast.info("로그아웃되었습니다.");
            window.location.href = '/login';
        }
    } else {
        // Fallback to browser confirm if toast system not available
        if (confirm("정말 로그아웃하시겠습니까?")) {
            if (localAuthEnabled) { await authReady; await authSession.logout(); window.authStore.clearAuth(); return; }
            logout().catch(error => console.error('Server logout failed:', error));
            window.authStore.clearAuth();
            window.location.href = '/login';
        }
    }
}
