import { localAuthEnabled } from '/src/features/auth/authConfig.js';
import { authStore } from '/src/features/auth/authStore.js';
import { isAuthenticated } from '/src/features/auth/authSession.js';
import { getPost, updatePost } from '/src/features/posts/api/postApi.js';
import { mountPostEditor } from '../postEditor.js';

const parts = window.location.pathname.split('/');
const postIndex = parts.indexOf('post');
const postId = postIndex === -1 ? null : parts[postIndex + 1];

if (!postId) {
    alert('게시글 ID를 찾을 수 없습니다.');
    window.location.href = '/index';
} else {
    const detailPath = `/post/${postId}`;
    mountPostEditor(document.getElementById('update-post-form'), {
        async loadPost() {
            if (localAuthEnabled) {
                await authStore.ready;
                if (!isAuthenticated()) return;
            }
            return getPost(postId);
        },
        savePost: ({ title, content }, imageKey) =>
            updatePost(postId, title.trim(), content.trim(), imageKey ?? undefined),
        afterSave: () => detailPath,
    });

    document.getElementById('cancel-btn').addEventListener('click', () => {
        if (confirm('수정을 취소하시겠습니까? 변경사항이 저장되지 않습니다.')) {
            window.location.href = detailPath;
        }
    });
}
