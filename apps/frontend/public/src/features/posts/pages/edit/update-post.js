import { normalizeApiError } from '/src/core/api/apiError.js';
import { isAuthenticated } from '/src/features/auth/authSession.js';
import { getPost, updatePost } from "/src/features/posts/api/postApi.js";
import { uploadImage } from "/src/shared/utils/uploadImage.js";
import { mountPostPhoto } from '../postPhoto.js';
import { showLoading, hideLoading, updateLoadingMessage } from "/src/shared/utils/loadingUtil.js";
import { editorState } from '/src/features/posts/pages/editorState.js';
const editor = editorState(document.getElementById('update-post-form'));
const submitButton = document.getElementById('update-btn');
submitButton.disabled = true;

// URL에서 게시글 ID 가져오기
const path = window.location.pathname;
const parts = path.split('/');
// /post/:postId/edit 경로에서 postId 추출
const postIdIndex = parts.indexOf('post');
const postId = postIdIndex !== -1 && parts[postIdIndex + 1] ? parts[postIdIndex + 1] : null;

if (!postId) {
    alert('게시글 ID를 찾을 수 없습니다.');
    window.location.href = '/index';
}

let currentPost = null;
const photo = mountPostPhoto(document.getElementById('update-post-form'), error => {
    alert(error.code === 'IMAGE_SIZE' ? '파일 크기는 ' + error.limitMiB + 'MB를 초과할 수 없습니다.' : error.message);
});

// 페이지 초기화
async function initPage() {
    if (window.LOCAL_AUTH) {
        await window.authStore.ready;
        if (!isAuthenticated()) return;
    }
    try {
        // 기존 게시글 데이터 가져오기
        currentPost = await getPost(postId);
        submitButton.disabled = false;

        // 폼에 기존 데이터 채우기
        document.getElementById('title').value = currentPost.title;
        document.getElementById('content').value = currentPost.contentDetail.content;

        photo.showExisting(currentPost.contentDetail.postImageUrl);
    } catch (error) {
        if (window.LOCAL_AUTH && normalizeApiError(error).kind === 'auth') return;
        console.error('게시글 조회 실패:', error);
        editor.message('레시피를 불러오지 못했어요. 새로고침해 다시 시도해 주세요.');
    }
}

// 취소 버튼
document.getElementById('cancel-btn').addEventListener('click', () => {
    if (confirm('수정을 취소하시겠습니까? 변경사항이 저장되지 않습니다.')) {
        window.location.href = `/post/${postId}`;
    }
});

// 게시글 수정 폼 제출
document.getElementById('update-post-form').addEventListener('submit', async (event) => {
    event.preventDefault();
    if (!currentPost || !editor.begin()) return;
    let navigating = false;

    const title = document.getElementById('title').value.trim();
    const content = document.getElementById('content').value.trim();

    if (!title) {
        window.toast.warning('제목을 입력해주세요.');
        return;
    }

    if (!content) {
        window.toast.warning('내용을 입력해주세요.');
        return;
    }

    // 즉시 로딩 표시
    showLoading('게시글 수정 준비 중...');

    try {
        let postImageKey = null;

        // 이미지 처리 로직
        const newImageFile = photo.file;
        if (newImageFile) {
            // 새 이미지를 업로드하는 경우
            try {
                postImageKey = await uploadImage(newImageFile, { kind: 'POST_IMAGE', onStage(stage) {
                    updateLoadingMessage(stage === 'prepare' ? '이미지 업로드 준비 중...' : '이미지 업로드 중...');
                    if (stage === 'upload') editor.message('사진을 업로드하는 중이에요…');
                } });
            } catch (error) {
                hideLoading();
                window.toast.error(error.stage === 'validate' ? error.message : '이미지 업로드에 실패했습니다. 다시 시도해주세요.');
                editor.message(error.stage === 'validate' ? error.message : '사진 업로드에 실패했어요. 입력은 보존되어 있어요. 다시 시도해 주세요.');
                return;
            }
        }

        updateLoadingMessage('게시글 수정 중...');
        editor.message('레시피를 저장하는 중이에요…');
        const updatedPost = await updatePost(postId, title, content, postImageKey ?? undefined);

        updateLoadingMessage('완료! 이동 중...');
        window.toast.success('게시글이 수정되었습니다.');
        navigating = true;
        setTimeout(() => {
            window.location.href = `/post/${postId}`;
        }, 1000);

    } catch (error) {
        console.error('게시글 수정 실패:', error);
        editor.message('저장하지 못했어요. 입력은 보존되어 있어요. 다시 시도해 주세요.');
        hideLoading();

        window.toast.error(normalizeApiError(error, {
            forbidden: '게시글 수정 권한이 없습니다.',
            notFound: '게시글을 찾을 수 없습니다.',
            default: '게시글 수정에 실패했습니다. 다시 시도해주세요.',
        }).message);
    } finally {
        if (!navigating) editor.finish();
    }
});

// 페이지 로드 시 초기화
document.addEventListener('DOMContentLoaded', () => {
    initPage();
});
