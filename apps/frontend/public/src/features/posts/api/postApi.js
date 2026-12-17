import apiClient from "/src/core/api/api.js";



/**
 * @typedef {{nickname: string, authorProfileUrl: string|null}} PostAuthor
 */
/**
 * @typedef {{likeCount: number, commentCount: number, viewCount: number}} PostCounts
 */
/**
 * @typedef {{postId: string, title: string, createdAt: string, author: PostAuthor, stats: PostCounts}} PostSummary
 */
/**
 * @typedef {PostSummary & {updatedAt: string|null, contentDetail: {content: string, postImageUrl: string|null}, stats: PostCounts & {isLiked: boolean}}} PostDetail
 */

/**
 * List summaries in server order. The summary has no photo field.
 * @param {string|null} [cursorId]
 * @param {string|null} [cursorCreatedAt] Original server timestamp, including fractional seconds.
 * @param {number} [size]
 * @returns {Promise<import('../../../core/api/api.js').SliceResponse<PostSummary>>}
 */
export async function getPosts(cursorId, cursorCreatedAt, size){
    try {
        const response = await apiClient.get(`/posts`, {
            //null이면 포함 안시킴
            params: {
                cursorId,
                cursorCreatedAt,
                size
            }
        });
        return response;
    } catch (error) {
        console.error('게시글 목록 조회 실패', error);
        throw error;
    }
}


/**
 * Read one post with its content, image URL and viewer-specific like state.
 * @param {string} postId
 * @returns {Promise<PostDetail>}
 */
export async function getPost(postId){
    try {
        const response = await apiClient.get(`/posts/${postId}`);
        return response;
    } catch (error) {
        console.error('게시글 조회 실패', error);
        throw error;
    }
}


/**
 * Create a post with an optional uploaded object key.
 * @param {string} title
 * @param {string} content
 * @param {string|null} [postImageKey]
 * @returns {Promise<PostDetail>}
 */
export async function creatPost(title, content, postImageKey){
    try {
        const response = await apiClient.post(`/posts`, {
            title,
            content,
            postImageKey
        });
        return response;
    } catch (error) {
        console.error('게시글 생성 실패', error);
        throw error;
    }
}

/**
 * Omit the image key to retain the previous photo.
 * @param {string} postId
 * @param {string} title
 * @param {string} content
 * @param {string|null} [postImageKey]
 * @returns {Promise<PostDetail>}
 */
export async function updatePost(postId, title, content, postImageKey){
    try {
        const response = await apiClient.patch(`/posts/${postId}`, {
            title,
            content,
            postImageKey
        });
        return response;
    } catch (error) {
        console.error('게시글 수정 실패', error);
        throw error;
    }
}


/**
 * Axios exposes the empty 204 browser response body.
 * @param {string} postId
 * @returns {Promise<''>}
 */
export async function deletePost(postId){
    try {
        const response = await apiClient.delete(`/posts/${postId}`);
        return response;
    } catch (error) {
        console.error('게시글 삭제 실패', error);
        throw error;
    }
}
