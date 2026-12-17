import apiClient from "/src/core/api/api.js";

/**
 * Toggle the current viewer’s like. The controller returns HTTP 204.
 * @param {string} postId
 * @returns {Promise<''>}
 */
export async function like(postId){
    try {
        const response = await apiClient.post(`/posts/${postId}/likes`, {
            params: {
                postId
            }
        })
        return response;
    } catch (error) {
        console.error('좋아요 토글 실패', error);
        throw error;
    }
}
