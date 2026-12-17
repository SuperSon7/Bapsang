import { authStore } from '/src/features/auth/authStore.js';
import { isAuthenticated } from './authSession.js';

let pendingDialog = false;
const draftKey = postId => `bapsang-comment-draft:${postId}`;

/**
 * Consume the stored draft for this post when it is still fresh.
 * @param {string} postId
 * @param {HTMLTextAreaElement} input
 * @returns {void}
 */
export function restoreCommentDraft(postId, input) {
    try {
        const saved = JSON.parse(sessionStorage.getItem(draftKey(postId)) || 'null');
        if (saved && Date.now() - saved.savedAt < 30 * 60 * 1000 && typeof saved.content === 'string') input.value = saved.content;
        sessionStorage.removeItem(draftKey(postId));
    } catch { /* Draft storage is optional. */ }
}

/**
 * A guest gets a login prompt and a false result.
 * @param {string} action
 * @param {{postId?: string, input?: HTMLTextAreaElement, returnPath?: string}} [options]
 * @returns {Promise<boolean>}
 */
export async function requireLogin(action, { postId, input, returnPath } = {}) {
    await authStore.ready;
    if (isAuthenticated()) return true;
    if (pendingDialog) return false;
    pendingDialog = true;
    const opener = document.activeElement;
    const dialog = document.createElement('dialog');
    dialog.className = 'login-prompt';
    dialog.setAttribute('aria-labelledby', 'login-prompt-title');
    dialog.innerHTML = '<h2 id="login-prompt-title"></h2><p>로그인한 뒤 이어서 할 수 있어요.</p><p class="draft-warning" hidden></p><div class="login-prompt-actions"><button type="button" data-cancel>취소</button><a data-login>로그인</a></div>';
    dialog.querySelector('h2').textContent = `${action}에는 로그인이 필요해요`;
    const destination = returnPath || location.pathname + location.search;
    const login = dialog.querySelector('[data-login]');
    login.href = `/login?redirect=${encodeURIComponent(destination)}`;
    let saved = false;
    login.addEventListener('click', event => {
        if (!input || !postId || saved) return;
        try {
            sessionStorage.setItem(draftKey(postId), JSON.stringify({ content: input.value, savedAt: Date.now() }));
            saved = true;
        } catch {
            event.preventDefault();
            const warning = dialog.querySelector('.draft-warning');
            warning.hidden = false;
            warning.textContent = '초안을 보관할 수 없어요. 댓글을 복사한 뒤 로그인을 다시 눌러주세요.';
            saved = true;
        }
    });
    const close = () => dialog.close();
    dialog.querySelector('[data-cancel]').addEventListener('click', close);
    dialog.addEventListener('click', event => { if (event.target === dialog) close(); });
    dialog.addEventListener('close', () => { pendingDialog = false; dialog.remove(); opener?.focus(); }, { once: true });
    document.body.append(dialog);
    dialog.showModal();
    return false;
}
