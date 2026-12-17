import { localAuthEnabled } from '/src/features/auth/authConfig.js';
import { toast } from '/src/shared/component/toast/toast.js';
import { normalizeApiError } from '/src/core/api/apiError.js';
import { showLoading, hideLoading, updateLoadingMessage } from '/src/shared/utils/loadingUtil.js';
import { uploadImage } from '/src/shared/utils/uploadImage.js';
import { editorState } from './editorState.js';
import { mountPostPhoto } from './postPhoto.js';

/**
 * @typedef {object} PostEditorActions
 * @property {() => Promise<import('../api/postApi.js').PostDetail|undefined>} [loadPost] Present only when editing.
 * @property {(fields: {title: string, content: string}, imageKey: string|null) => Promise<import('../api/postApi.js').PostDetail>} savePost
 * @property {(post: import('../api/postApi.js').PostDetail) => string} afterSave Destination after a successful save.
 */

/**
 * Bind the shared create/edit form.
 * @param {HTMLFormElement} form
 * @param {PostEditorActions} options
 * @returns {void}
 */
export function mountPostEditor(form, { loadPost, savePost, afterSave }) {
    const editing = Boolean(loadPost);
    const action = editing ? '수정' : '작성';
    const editor = editorState(form);
    const title = form.querySelector('#title');
    const content = form.querySelector('#content');
    const submit = form.querySelector('[type=submit]');
    const photo = mountPostPhoto(form, error => {
        if (editing) {
            alert(error.code === 'IMAGE_SIZE' ? `파일 크기는 ${error.limitMiB}MB를 초과할 수 없습니다.` : error.message);
        } else {
            toast.warning(error.message);
        }
    });

    let ready = !editing;
    async function initialize() {
        try {
            const post = await loadPost();
            if (post === undefined) return;
            title.value = post.title;
            content.value = post.contentDetail.content;
            photo.showExisting(post.contentDetail.postImageUrl);
            ready = true;
            submit.disabled = false;
        } catch (error) {
            if (localAuthEnabled && normalizeApiError(error).kind === 'auth') return;
            editor.message('레시피를 불러오지 못했어요. 새로고침해 다시 시도해 주세요.');
        }
    }
    if (editing) {
        submit.disabled = true;
        if (document.readyState === 'loading') {
            document.addEventListener('DOMContentLoaded', initialize, { once: true });
        } else {
            initialize();
        }
    }

    function reportUploadError(error) {
        const validation = error.stage === 'validate';
        toast.error(editing && !validation ? '이미지 업로드에 실패했습니다. 다시 시도해주세요.' : error.message);
        if (validation) editor.message(error.message);
        else if (!editing && error.stage === 'prepare') {
            editor.message('사진 업로드 준비에 실패했어요. 입력은 보존되어 있어요. 다시 시도해 주세요.');
        } else {
            editor.message('사진 업로드에 실패했어요. 입력은 보존되어 있어요. 다시 시도해 주세요.');
        }
    }

    function onStage(stage) {
        updateLoadingMessage(stage === 'prepare' ? '이미지 업로드 준비 중...' : '이미지 업로드 중...');
        if (stage === 'upload') editor.message('사진을 업로드하는 중이에요…');
    }

    form.addEventListener('submit', async event => {
        event.preventDefault();
        if (!ready || !editor.begin()) return;
        const fields = { title: title.value, content: content.value };
        const file = photo.file;
        let navigating = false;
        showLoading(`게시글 ${action} 준비 중...`);
        try {
            let imageKey = null;
            if (file) {
                try {
                    imageKey = await uploadImage(file, { kind: 'POST_IMAGE', onStage });
                } catch (error) {
                    hideLoading();
                    reportUploadError(error);
                    return;
                }
            }
            updateLoadingMessage(`게시글 ${action} 중...`);
            editor.message('레시피를 저장하는 중이에요…');
            const post = await savePost(fields, imageKey);
            if (editing || post) {
                updateLoadingMessage('완료! 이동 중...');
                toast.success(editing ? '게시글이 수정되었습니다.' : '게시글 생성 성공!');
            }
            const destination = afterSave(post);
            setTimeout(() => { window.location.href = destination; }, 1000);
            navigating = true;
        } catch (error) {
            hideLoading();
            editor.message('저장하지 못했어요. 입력은 보존되어 있어요. 다시 시도해 주세요.');
            const message = editing ? normalizeApiError(error, {
                forbidden: '게시글 수정 권한이 없습니다.',
                notFound: '게시글을 찾을 수 없습니다.',
                default: '게시글 수정에 실패했습니다. 다시 시도해주세요.',
            }).message : '게시글 생성에 실패하였습니다.';
            toast.error(message);
        } finally {
            if (!navigating) editor.finish();
        }
    });
}
