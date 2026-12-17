import { normalizeApiError } from '/src/core/api/apiError.js';
import { creatPost } from "/src/features/posts/api/postApi.js";
import { imageValidationError, uploadImage } from "/src/shared/utils/uploadImage.js";
import { renderImagePreview } from "/src/shared/utils/fileUtils.js";
import { showLoading, hideLoading, updateLoadingMessage } from "/src/shared/utils/loadingUtil.js";
import { editorState } from '/src/features/posts/pages/editorState.js';
const editor = editorState(document.getElementById('post-form'));
const imageInput = document.getElementById('image-input');
const imagePreview = document.getElementById('image-preview');
const defaultImage = imagePreview.getAttribute('src');

imageInput.addEventListener('change', (event) => {
    const file = event.target.files[0];

    if(!file) {
        renderImagePreview(null, imagePreview, defaultImage);
        return;
    }

    const invalid = imageValidationError(file, 'POST_IMAGE');
    if (invalid) {
        imageInput.value = '';
        window.toast.warning(invalid.message);
        renderImagePreview(null, imagePreview, defaultImage);
        return;
    }
    console.log("이미지 미리보기 시작")
    renderImagePreview(file, imagePreview, defaultImage);
});

// 클릭 이벤트 리스너 추가
// Promise의 반환기다리는 await 쓰려면 async 필수임
// XXX 도메인여러개 쓰면 조심...
document.getElementById('post-form').addEventListener('submit', async (event) => {
    // 폼의 기본 동작 방지하기
    event.preventDefault();
    if (!editor.begin()) return;
    let navigating = false;

    // 즉시 로딩 표시
    showLoading('게시글 작성 준비 중...');

    try {
        // JS로 입력 값가져오기
        const title = document.getElementById('title').value;
        const content = document.getElementById('content').value;
        //TODO S3 연동해야함+이미지 처리로직
        //입력으로 받은 이미지파일
        const imageFile = document.getElementById('image-input').files[0];
        let postImageKey = null;
        if (imageFile) {
            try {
                postImageKey = await uploadImage(imageFile, { kind: 'POST_IMAGE', onStage(stage) {
                    updateLoadingMessage(stage === 'prepare' ? '이미지 업로드 준비 중...' : '이미지 업로드 중...');
                    if (stage === 'upload') editor.message('사진을 업로드하는 중이에요…');
                } });
            } catch (error) {
                hideLoading();
                window.toast.error(error.message);
                if (error.stage === 'validate') editor.message(error.message);
                else editor.message(error.stage === 'prepare'
                    ? '사진 업로드 준비에 실패했어요. 입력은 보존되어 있어요. 다시 시도해 주세요.'
                    : '사진 업로드에 실패했어요. 입력은 보존되어 있어요. 다시 시도해 주세요.');
                return;
            }
        }

        console.log('s3에 업로드 요청')
        updateLoadingMessage('게시글 작성 중...');
        editor.message('레시피를 저장하는 중이에요…');
        const newPost = await creatPost(title, content, postImageKey);

        if (newPost) {
            console.log('게시글 생성 성공');
            updateLoadingMessage('완료! 이동 중...');
            window.toast.success('게시글 생성 성공!');
        }

        //받아온 데이터 보관
        sessionStorage.setItem("tempPost", JSON.stringify(newPost));
        navigating = true;
        setTimeout(() => {
            window.location.href = `/post/${newPost.postId}`;
        }, 1000);

    } catch (error) {
        console.error(normalizeApiError(error));
        hideLoading();
        window.toast.error('게시글 생성에 실패하였습니다.');
        editor.message('저장하지 못했어요. 입력은 보존되어 있어요. 다시 시도해 주세요.');
    } finally {
        if (!navigating) editor.finish();
    }
});
