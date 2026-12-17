import apiClient from "/src/core/api/api.js";

/**
 * @typedef {{nickname: string, authorProfileImageUrl: string|null}} CommentAuthor
 */
/**
 * @typedef {object} CommentNode
 * @property {string} commentId
 * @property {string|null} parentId Null for a root.
 * @property {string} content Deleted nodes carry a placeholder.
 * @property {string} commentGroup Root ID shared by descendants.
 * @property {string} createdAt
 * @property {number} depth
 * @property {CommentAuthor|null} author Null for a deleted comment.
 * @property {'ACTIVE'|'BLOCKED'|'REPORTED'|'DELETED'} status
 * @property {CommentNode[]} replies
 * @property {boolean} hasMore
 * @property {number} replyCount
 */

/**
 * Page root comments; their replies are nested.
 * @param {string} postId
 * @param {string|null} [cursorId]
 * @param {string|null} [cursorCreatedAt] Original server timestamp, including fractional seconds.
 * @param {number} [size]
 * @returns {Promise<import('../../../core/api/api.js').SliceResponse<CommentNode>>}
 */
export async function getComments(postId, cursorId, cursorCreatedAt, size){
    try {
        const response = await apiClient.get(`/posts/${postId}/comments`, {
            params: {
                cursorId,
                cursorCreatedAt,
                size
            }
        });
        return response;
    } catch (error) {
        console.error('댓글 목록 조회 실패', error);
        throw error;
    }
}


/**
 * Create a root when parentId is absent.
 * @param {string} postId
 * @param {string} content
 * @param {string|null} [parentId]
 * @returns {Promise<CommentNode>}
 */
export async function createComment(postId, content, parentId){
    try {
        const response = await apiClient.post(`/posts/${postId}/comments`, {
        params: {
            postId
        },
            content,
            parentId
        });
        return response;
    } catch (error) {
        console.error('댓글 생성 실패', error);
        throw error;
    }
}


/**
 * The edit response uses id, while list rows use commentId.
 * @param {string} postId
 * @param {string} commentId
 * @param {string} content
 * @returns {Promise<{id: string, content: string, updatedAt: string}>}
 */
export async function updateComment(postId, commentId, content){
    try {
        const response = await apiClient.patch(
            `/posts/${postId}/comments/${commentId}`, {
            content
        });
        return response;
    } catch (error) {
        console.error('댓글 수정 실패', error);
        throw error;
    }
}


/**
 * Delete a comment and return the empty 204 body.
 * @param {string} postId
 * @param {string} commentId
 * @returns {Promise<''>}
 */
export async function deleteComment(postId, commentId){
    try {
        const response = await apiClient.delete(
            `/posts/${postId}/comments/${commentId}`);
        return response;
    } catch (error) {
        console.error('댓글 삭제 실패', error);
        throw error;
    }
}
