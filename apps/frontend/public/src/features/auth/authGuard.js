import { redirectToLogin } from './returnPath.js';

/**
 * 인증이 필요한 페이지에서 로그인 여부를 확인하는 가드
 * 로그인되지 않은 사용자를 로그인 페이지로 리다이렉트
 *
 * 사용법: 보호가 필요한 HTML 페이지에서 이 스크립트를 import
 * <script type="module" src="/src/features/auth/authGuard.js"></script>
 */
import { localAuthEnabled, authReady, isAuthenticated, goToLogin } from './authSession.js';
if (localAuthEnabled) await authReady;
if (!isAuthenticated()) {
    if (localAuthEnabled) goToLogin();
    else redirectToLogin(window.location);
}
