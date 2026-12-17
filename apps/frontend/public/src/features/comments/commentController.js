import { authStore } from '/src/features/auth/authStore.js';
import { toast } from '/src/shared/component/toast/toast.js';
import { insertRootComment, renderCommentPage } from './commentRenderer.js';
import { createPager } from '/src/shared/utils/cursorPaging.js';
import { requireLogin, restoreCommentDraft } from '/src/features/auth/protectedAction.js';

/**
 * 댓글의 액션 버튼 클릭을 다루는 함수
 * @param event : 클릭이벤트
 * */
function handleCommentClick(event, postId, api) {
    const clickedElement = event.target;

    //"더보기(⁝)" 버튼을 눌렀는지 확인
    const moreBtn = clickedElement.closest('.more-btn');
    if (moreBtn) {
        const menu = moreBtn.nextElementSibling;  //.moreBtn
        if (menu && menu.classList.contains('more-menu')) {
            // 다른 메뉴들 닫기
            const allMenus = event.currentTarget.querySelectorAll('.more-menu.active');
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
        const allMenus = event.currentTarget.querySelectorAll('.more-menu.active');
        allMenus.forEach(menu => menu.classList.remove('active'));
    }

    //수정 버튼
    const editBtn = clickedElement.closest('.edit-btn');
    if (editBtn) {
        const commentLi = clickedElement.closest('li[data-comment-id]');
        const commentId = commentLi.dataset.commentId;

        enterEditMode(postId, commentId, commentLi, api);
        return;
    }

    //삭제 버튼
    const deleteBtn = clickedElement.closest('.delete-btn');
    if (deleteBtn) {
        const commentLi = clickedElement.closest('li[data-comment-id]');
        const commentId = commentLi.dataset.commentId;

        checkCommentDelete(postId, commentId, commentLi, api);
        return;
    }
}

/**
 * 댓글 삭제를 처리하는 함수
 * @param postId : 게시글 ID
 * @param commentId : 댓글 ID
 * @param commentLi : 삭제할 댓글 DOM 요소
 */
async function checkCommentDelete(postId, commentId, commentLi, api) {
    const confirmed = await toast.confirm(
        "댓글 삭제",
        "정말 삭제하시겠습니까?\n\n삭제한 댓글은 복구할 수 없습니다.",
        { confirmText: "삭제", cancelText: "취소" }
    );

    if (confirmed) {
        try {
            await api.deleteComment(postId, commentId);
            if (commentLi.querySelector(':scope > .reply-list')?.children.length) {
                commentLi.dataset.authorNickname = '';
                commentLi.dataset.commentContent = '';
                commentLi.querySelector(':scope > .comment-header .author-id').textContent = '삭제된 댓글';
                commentLi.querySelector(':scope > .comment-content').textContent = '삭제된 댓글입니다.';
                commentLi.querySelector(':scope > .comment-actions').hidden = true;
            } else {
                commentLi.remove();
            }
            toast.success('댓글이 삭제되었습니다.');
        } catch (error) {
            console.error('댓글 삭제 실패:', error);
            toast.error('댓글 삭제에 실패했습니다. 다시 시도해주세요.');
        }
    }
}

/**
 * 댓글 수정 모드로 전환하는 함수
 * @param postId : 게시글 ID
 * @param commentId : 댓글 ID
 * @param commentLi : 수정할 댓글 DOM 요소
 */
function enterEditMode(postId, commentId, commentLi, api) {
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

    const document = commentLi.ownerDocument;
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
    saveBtn.addEventListener('click', () => saveCommentEdit(postId, commentId, commentLi, textarea.value.trim(), originalContent, api));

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
async function saveCommentEdit(postId, commentId, commentLi, newContent, originalContent, api) {
    if (!newContent) {
        toast.warning('댓글 내용을 입력하세요.');
        return;
    }

    if (newContent === originalContent) {
        // 내용이 변경되지 않은 경우 그냥 취소
        cancelCommentEdit(commentLi, originalContent);
        return;
    }

    try {
        await api.updateComment(postId, commentId, newContent);

        // 수정 모드 종료
        commentLi.classList.remove('editing');

        // 데이터 속성 업데이트
        commentLi.dataset.commentContent = newContent;

        // 화면에 새로운 내용 표시
        const commentContentDiv = commentLi.querySelector('.comment-content');
        commentContentDiv.textContent = newContent;

        toast.success('댓글이 수정되었습니다.');
    } catch (error) {
        console.error('댓글 수정 실패:', error);
        toast.error('댓글 수정에 실패했습니다. 다시 시도해주세요.');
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

/**
 * @typedef {object} CommentOptions
 * @property {string} postId
 * @property {typeof import('./api/commentsApi.js')} api
 * @property {import('../../core/api/api.js').SliceResponse<import('./api/commentsApi.js').CommentNode>|{items: []}} [initialPage] Newly created posts supply only an empty items list.
 */

/**
 * Bind delegated actions, draft restoration and cursor paging.
 * @param {HTMLElement} container
 * @param {CommentOptions} options
 * @returns {void}
 */
export function mountComments(container, { postId, api, initialPage }) {
    const list = container.querySelector('#comment-list');
    const status = container.querySelector('#comment-status');
    const button = container.querySelector('#comment-more');
    const input = container.querySelector('#comment-input');
    const submit = container.querySelector('#comment-submit-btn');
    const template = container.ownerDocument.getElementById('comment-template');
    const view = () => ({ template, viewerNickname: authStore.getNickname() });

    list.addEventListener('click', event => handleCommentClick(event, postId, api));
    container.querySelector('.comment-jump')?.addEventListener('click', () => input.focus());
    restoreCommentDraft(postId, input);
    submit.addEventListener('click', async () => {
        if (!await requireLogin('댓글 작성', { postId, input })) return;
        const content = input.value;
        if (!content.trim()) {
            toast.warning('댓글 내용을 입력하세요');
            return;
        }
        try {
            const created = await api.createComment(postId, content);
            insertRootComment(list, created, view(), { newest: true });
            status.textContent = '';
            input.value = '';
            toast.success('댓글이 등록되었습니다.');
        } catch (error) {
            console.log('댓글 등록 실패 :', error);
            toast.error('댓글 등록 실패, 재시도해주세요.');
        }
    });

    const pager = createPager();
    const append = items => {
        renderCommentPage(list, status, items, view());
    };
    const load = async (page, options) => {
        if (!pager.begin(options)) return;
        button.disabled = true;
        status.textContent = '댓글을 불러오는 중이에요…';
        try {
            const response = page ?? await api.getComments(postId, pager.cursor?.id, pager.cursor?.createdAt, 20);
            pager.accept(response, append);
            button.hidden = pager.state === 'done';
            button.textContent = '댓글 더보기';
        } catch {
            pager.fail();
            status.textContent = '댓글을 불러오지 못했어요. 다시 시도해 주세요.';
            button.textContent = '댓글 다시 불러오기';
            button.hidden = false;
        } finally { button.disabled = false; }
    };
    button.addEventListener('click', () => load(undefined, { retry: true }));
    load(initialPage);
}
