import { normalizeApiError } from '/src/core/api/apiError.js';
import { renderPost, setupPostActionListeners } from '/src/features/posts/pages/detail/post.js'
import { getPost, getPosts} from "/src/features/posts/api/postApi.js";
import { createComment, getComments } from "/src/features/comments/api/commentsApi.js";
import { handleCommentClick, renderComment, setupCommentForm } from "/src/features/posts/pages/detail/commentSection.js";
import { like } from "/src/features/posts/api/interactionApi.js";
import { requireLogin } from '/src/features/auth/protectedAction.js';
document.addEventListener("DOMContentLoaded", function (){

    const currentLoggedInUserID="postAuthorID";

    const postArticle = document.querySelector(".post");
    if (currentLoggedInUserID === postArticle.dataset.authorId) {
        postArticle.querySelector('.post-actions').style.display = 'inline-block';
    }
})
let isProcessingLike = false;

/**
 * 좋아요 버튼 상태에 따른 Api를 호출하고 좋아요수를 변화시키는 함수
 * @param postId 현재 게시글 아이디
 * @param isLiked 게시글 진입시 사용자의 좋아요 여부
 * @param likeCount 게시글 집입시 좋야요 수
 * */

function setupLikeButton(postId, isLiked, likeCount) {

    const likeButton = document.getElementById("like-button");
    const likeCountSpan = document.getElementById("like-count");

    //초기 상태 설정
    let currentIsLiked = isLiked;
    let currentLikeCount = likeCount;
    updateLikeUI(currentIsLiked, currentLikeCount);

    //클릭 이벤트
    likeButton.addEventListener("click", async () => {
        if (!await requireLogin('좋아요')) return;
        if (isProcessingLike) return; //서버 응답대기중이면 무시
        isProcessingLike = true;

        //낙관적 업데이트
        const previousIsLiked = currentIsLiked;
        const previousLikeCount = currentLikeCount;

        currentIsLiked = !previousIsLiked;
        currentLikeCount = previousIsLiked ? previousLikeCount - 1 : previousLikeCount + 1;
        updateLikeUI(currentIsLiked, currentLikeCount);

        try{
            if (currentIsLiked) {
                await like(postId);
            } else {
                await like(postId);
            }

        } catch(error) {
            console.error("좋아요 처리 실패 :", error);
            window.toast.error("좋아요 처리에 실패했습니다. 다시 시도해 주세요");

            currentIsLiked=previousIsLiked;
            currentLikeCount=previousLikeCount;
            updateLikeUI(currentIsLiked, currentLikeCount);
        } finally {
            isProcessingLike = false;
        }
    })
}

/**
 * UI업데이트 전용 함수
 * @param isLiked 사용자가 좋아요 상태인지 여부
 * @param count 좋아요 수
 * */
function updateLikeUI(isLiked, count) {
    const likeButton = document.getElementById('like-button');
    const likeIcon = likeButton.querySelector('.like-icon');
    const likeText = likeButton.querySelector('.like-text');
    const likeCountSpan = document.getElementById("post-likes");

    likeButton.classList.toggle('liked', isLiked);
    likeButton.setAttribute('aria-pressed', String(Boolean(isLiked)));

    // 아이콘 업데이트
    if (likeIcon) {
        likeIcon.setAttribute('data-lucide', isLiked ? 'heart' : 'heart');
        if (window.lucide) {
            lucide.createIcons();
        }
    }

    // 텍스트 업데이트
    if (likeText) {
        likeText.textContent = isLiked ? '좋아요 취소' : '좋아요';
    }

    likeCountSpan.textContent = count;
}

//URL에서 게시글 아이디 가져오기
const path = window.location.pathname;
const parts = path.split('/');
const postId = parts.pop()
//메인로직
//게시글을 상세 조회하는 메서드
async function initPage() {
    await window.authStore?.ready;
    try {
        let post;
        let commentData;
         //세션확인
        const tempPostData = sessionStorage.getItem("tempPost");
        if (tempPostData) {
            const tempPost = JSON.parse(tempPostData);
            if(tempPost.postId === postId) {
                console.log('세션데이터 이용');
                post = tempPost;
                sessionStorage.removeItem("tempPost");
                commentData = {items : [] }
            }
        }
        if (!post) {
            console.log("API 호출 (Promise.all)");
            post = await getPost(postId);
        }

        renderPost(post);
        document.getElementById('post-container').hidden = false;
        document.getElementById('post-status').hidden = true;

        setupLikeButton(post.postId, post.stats.isLiked, post.stats.likeCount);
        setupCommentForm(postId);
        document.getElementById('comment-list').addEventListener('click', handleCommentClick);
        document.querySelector('.comment-jump').addEventListener('click', () => document.getElementById('comment-input').focus());
        const commentListContainer = document.getElementById('comment-list');
        setupCommentPaging(postId, commentData);


    } catch (err) {
        console.error("페이지 로딩 실패:", err);
        document.getElementById('post-status').textContent = normalizeApiError(err, {
            notFound: '찾을 수 없는 레시피예요. 삭제되었거나 주소가 바뀌었을 수 있어요.',
            default: '레시피를 불러오지 못했어요. 페이지를 새로고침해 주세요.',
        }).message;
    }
}

function setupCommentPaging(postId, initialPage) {
    const list = document.getElementById('comment-list');
    const button = document.getElementById('comment-more');
    const status = document.getElementById('comment-status');
    let cursor;
    let busy = false;
    const append = page => {
        if (page.hasMore && (!page.nextCursor?.id || !page.nextCursor?.createdAt
            || (page.nextCursor.id === cursor?.id && page.nextCursor.createdAt === cursor?.createdAt))) {
            throw new Error('Invalid or repeated comment cursor');
        }
        for (const comment of page.items) {
            if (Array.from(list.children).some(row => row.dataset.commentId === String(comment.commentId))) continue;
            const element = renderComment(comment);
            list.append(element);
        }
        cursor = page.nextCursor;
        button.hidden = !page.hasMore;
        button.textContent = '댓글 더보기';
        status.textContent = list.children.length ? '' : '첫 댓글을 남겨보세요.';
    };
    const load = async () => {
        if (busy) return;
        busy = true;
        button.disabled = true;
        status.textContent = '댓글을 불러오는 중이에요…';
        try { append(await getComments(postId, cursor?.id, cursor?.createdAt, 20)); }
        catch {
            status.textContent = '댓글을 불러오지 못했어요. 다시 시도해 주세요.';
            button.textContent = '댓글 다시 불러오기';
            button.hidden = false;
        } finally { busy = false; button.disabled = false; }
    };
    button.addEventListener('click', load);
    if (initialPage) append(initialPage);
    else load();
}

initPage();

