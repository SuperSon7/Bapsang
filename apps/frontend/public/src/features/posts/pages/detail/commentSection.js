import { insertRootComment } from '/src/features/comments/commentRenderer.js';
import {createComment, deleteComment, updateComment} from "/src/features/comments/api/commentsApi.js";
import {getComments} from "/src/features/comments/api/commentsApi.js";
import { requireLogin, restoreCommentDraft } from '/src/features/auth/protectedAction.js';

export function getCommentView() {
    return { template: document.getElementById('comment-template'), viewerNickname: window.authStore.getNickname() };
}

/**
 * 댓글의 액션 버튼 클릭을 다루는 함수
 * @param event : 클릭이벤트
 * */
export function handleCommentClick(event) {
    const clickedElement = event.target;

    //"더보기(⁝)" 버튼을 눌렀는지 확인
    const moreBtn = clickedElement.closest('.more-btn');
    if (moreBtn) {
        const menu = moreBtn.nextElementSibling;  //.moreBtn
        if (menu && menu.classList.contains('more-menu')) {
            // 다른 메뉴들 닫기
            const allMenus = document.querySelectorAll('.more-menu.active');
            allMenus.forEach(m => {
                if (m !== menu) {
                    m.classList.remove('active');
                }
            });
            // 현재 메뉴 토글
            menu.classList.toggle("active");
        }
        return;
    }

    // 메뉴 외부 클릭 시 모든 메뉴 닫기
    const isMenuClick = clickedElement.closest('.more-menu') || clickedElement.closest('.more-btn');
    if (!isMenuClick) {
        const allMenus = document.querySelectorAll('.more-menu.active');
        allMenus.forEach(menu => menu.classList.remove('active'));
    }

    //수정 버튼
    const editBtn = clickedElement.closest('.edit-btn');
    if (editBtn) {
        const commentLi = clickedElement.closest('li[data-comment-id]');
        const commentId = commentLi.dataset.commentId;

        // URL에서 postId 가져오기
        const path = window.location.pathname;
        const parts = path.split('/');
        const postId = parts.pop();

        enterEditMode(postId, commentId, commentLi);
        return;
    }

    //삭제 버튼
    const deleteBtn = clickedElement.closest('.delete-btn');
    if (deleteBtn) {
        const commentLi = clickedElement.closest('li[data-comment-id]');
        const commentId = commentLi.dataset.commentId;

        // URL에서 postId 가져오기
        const path = window.location.pathname;
        const parts = path.split('/');
        const postId = parts.pop();

        checkCommentDelete(postId, commentId, commentLi);
        return;
    }
}

/**
 * 댓글 삭제를 처리하는 함수
 * @param postId : 게시글 ID
 * @param commentId : 댓글 ID
 * @param commentLi : 삭제할 댓글 DOM 요소
 */
async function checkCommentDelete(postId, commentId, commentLi) {
    const confirmed = await window.toast.confirm(
        "댓글 삭제",
        "정말 삭제하시겠습니까?\n\n삭제한 댓글은 복구할 수 없습니다.",
        { confirmText: "삭제", cancelText: "취소" }
    );

    if (confirmed) {
        try {
            await deleteComment(postId, commentId);
            if (commentLi.querySelector(':scope > .reply-list')?.children.length) {
                commentLi.dataset.authorNickname = '';
                commentLi.dataset.commentContent = '';
                commentLi.querySelector(':scope > .comment-header .author-id').textContent = '삭제된 댓글';
                commentLi.querySelector(':scope > .comment-content').textContent = '삭제된 댓글입니다.';
                commentLi.querySelector(':scope > .comment-actions').hidden = true;
            } else {
                commentLi.remove();
            }
            window.toast.success('댓글이 삭제되었습니다.');
        } catch (error) {
            console.error('댓글 삭제 실패:', error);
            window.toast.error('댓글 삭제에 실패했습니다. 다시 시도해주세요.');
        }
    }
}

/**
 * 댓글 수정 모드로 전환하는 함수
 * @param postId : 게시글 ID
 * @param commentId : 댓글 ID
 * @param commentLi : 수정할 댓글 DOM 요소
 */
function enterEditMode(postId, commentId, commentLi) {
    // 이미 수정 모드인 경우 무시
    if (commentLi.classList.contains('editing')) {
        return;
    }

    // 원본 내용 저장
    const originalContent = commentLi.dataset.commentContent;
    const commentContentDiv = commentLi.querySelector('.comment-content');

    // 수정 모드 플래그 추가
    commentLi.classList.add('editing');

    // 더보기 메뉴 숨기기
    const moreMenu = commentLi.querySelector('.more-menu');
    if (moreMenu) {
        moreMenu.classList.remove('active');
    }

    const textarea = document.createElement('textarea');
    textarea.className = 'comment-edit-textarea';
    textarea.value = originalContent;

    const saveBtn = document.createElement('button');
    saveBtn.type = 'button';
    saveBtn.className = 'save-edit-btn';
    saveBtn.textContent = '저장';

    const cancelBtn = document.createElement('button');
    cancelBtn.type = 'button';
    cancelBtn.className = 'cancel-edit-btn';
    cancelBtn.textContent = '취소';

    const actions = document.createElement('div');
    actions.className = 'comment-edit-actions';
    actions.append(saveBtn, cancelBtn);
    commentContentDiv.replaceChildren(textarea, actions);

    // 저장 버튼 이벤트
    saveBtn.addEventListener('click', () => saveCommentEdit(postId, commentId, commentLi, textarea.value.trim(), originalContent));

    // 취소 버튼 이벤트
    cancelBtn.addEventListener('click', () => cancelCommentEdit(commentLi, originalContent));

    // textarea 포커스 및 커서를 끝으로 이동
    textarea.focus();
    textarea.setSelectionRange(textarea.value.length, textarea.value.length);
}

/**
 * 댓글 수정 저장하는 함수
 * @param postId : 게시글 ID
 * @param commentId : 댓글 ID
 * @param commentLi : 댓글 DOM 요소
 * @param newContent : 새로운 댓글 내용
 * @param originalContent : 원본 댓글 내용
 */
async function saveCommentEdit(postId, commentId, commentLi, newContent, originalContent) {
    if (!newContent) {
        window.toast.warning('댓글 내용을 입력하세요.');
        return;
    }

    if (newContent === originalContent) {
        // 내용이 변경되지 않은 경우 그냥 취소
        cancelCommentEdit(commentLi, originalContent);
        return;
    }

    try {
        const updatedComment = await updateComment(postId, commentId, newContent);

        // 수정 모드 종료
        commentLi.classList.remove('editing');

        // 데이터 속성 업데이트
        commentLi.dataset.commentContent = newContent;

        // 화면에 새로운 내용 표시
        const commentContentDiv = commentLi.querySelector('.comment-content');
        commentContentDiv.textContent = newContent;

        window.toast.success('댓글이 수정되었습니다.');
    } catch (error) {
        console.error('댓글 수정 실패:', error);
        window.toast.error('댓글 수정에 실패했습니다. 다시 시도해주세요.');
    }
}

/**
 * 댓글 수정 취소하는 함수
 * @param commentLi : 댓글 DOM 요소
 * @param originalContent : 원본 댓글 내용
 */
function cancelCommentEdit(commentLi, originalContent) {
    // 수정 모드 종료
    commentLi.classList.remove('editing');

    // 원본 내용으로 되돌림
    const commentContentDiv = commentLi.querySelector('.comment-content');
    commentContentDiv.textContent = originalContent;
}

export function setupCommentForm(postId) {
    const commentInput = document.getElementById('comment-input');
    const commentSubmitBtn = document.getElementById('comment-submit-btn');

    if (!commentInput || !commentSubmitBtn) {
        console.error('댓글 폼 요소 찾을 수 없음');
        return;
    }

    restoreCommentDraft(postId, commentInput);
    commentSubmitBtn.addEventListener('click', async e => {
        if (!await requireLogin('댓글 작성', { postId, input: commentInput })) return;
        const content =commentInput.value;
        if(!content.trim()) {
            window.toast.warning('댓글 내용을 입력하세요');
            return;
        }

        try {
            const newComment = await createComment(postId, content);

            insertRootComment(document.getElementById('comment-list'), newComment, getCommentView(), { newest: true });
            document.getElementById('comment-status').textContent = '';
            //입력창 비우기
            commentInput.value = '';
            window.toast.success('댓글이 등록되었습니다.');

        }catch (error) {
            console.log('댓글 등록 실패 :', error);
            window.toast.error('댓글 등록 실패, 재시도해주세요.');
        }
    });

}
