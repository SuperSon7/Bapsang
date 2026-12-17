import { authReady, authSession, goToLogin, isAuthenticated } from '/src/features/auth/authSession.js';
import { getUser } from '/src/features/user/api/userApi.js';

export async function initializeLocalLogin() {
    const form = document.getElementById('login-form');
    form.classList.add('local-auth');
    for (const group of form.querySelectorAll('.form-group')) group.remove();
    document.querySelector('.form-footer').remove();
    const button = document.getElementById('login-button');
    button.type = 'button';
    button.textContent = '로그인 준비 중…';
    button.disabled = true;
    const status = document.createElement('p');
    status.setAttribute('role', 'status');
    form.prepend(status);
    const reasons = {
        unlinked: '연결된 밥상머리 계정이 없습니다. 로컬 회원 연결을 확인한 뒤 다시 로그인하세요.',
        ownership: '다른 회원의 글은 수정할 수 없습니다. 다시 로그인해주세요.',
        session: '로그인이 필요합니다. Keycloak으로 다시 로그인해주세요.',
        managed: '로컬 계정은 Keycloak에서 관리합니다.',
        unavailable: '서버에 연결하지 못했습니다. 잠시 후 다시 로그인해주세요.',
    };
    status.textContent = reasons[new URLSearchParams(location.search).get('reason')]
        || '로컬 Keycloak 계정으로 로그인합니다.';
    await authReady;
    await window.authStore.ready;
    if (location.pathname === '/auth/callback') {
        if (!isAuthenticated()) { goToLogin(); return; }
        try {
            window.authStore.setUser(await getUser());
            location.replace(authSession.returnPath());
        } catch { /* The interceptor displays the authentication reason. */ }
        return;
    }
    button.disabled = false;
    button.textContent = 'Keycloak으로 로그인';
    let reconnect = false;
    button.addEventListener('click', async () => {
        if (reconnect) { location.reload(); return; }
        button.disabled = true;
        button.textContent = '로그인 화면으로 이동 중…';
        try {
            if (!authSession) throw new Error('Unavailable');
            await authSession.login(new URLSearchParams(location.search).get('redirect'));
        } catch {
            status.textContent = '로그인 서버에 연결하지 못했습니다. 다시 연결해주세요.';
            reconnect = true;
            button.disabled = false;
            button.textContent = '다시 연결';
        }
    });
}
