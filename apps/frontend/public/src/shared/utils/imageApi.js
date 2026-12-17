import lambdaClient from "/src/core/api/lambdaClient.js";

/**
 * External presign response as consumed by the upload flow.
 * @param {string} fileName
 * @param {string} contentType
 * @param {number} fileSizeByte
 * @param {'POST_IMAGE'|'PROFILE_IMAGE'|'TEMP_PROFILE_IMAGE'} category
 * @returns {Promise<{presignedUrl: string, objectKey: string, contentType?: string}>}
 */
export function getPresignTempUrl(fileName, contentType, fileSizeByte, category) {
    return lambdaClient.post('/uploads/presign/temp', { fileName, contentType, fileSizeByte, category });
}

/**
 * External presign response as consumed by the upload flow.
 * @param {string} fileName
 * @param {string} contentType
 * @param {number} fileSizeByte
 * @param {'POST_IMAGE'|'PROFILE_IMAGE'|'TEMP_PROFILE_IMAGE'} category
 * @returns {Promise<{presignedUrl: string, objectKey: string, contentType?: string}>}
 */
export function getPresignUrl(fileName, contentType, fileSizeByte, category) {
    return lambdaClient.post('/uploads/presign', { fileName, contentType, fileSizeByte, category });
}

/**
 * PUT the original bytes using the selected MIME type.
 * @param {string} presignedUrl
 * @param {File} imageFile
 * @returns {Promise<Response>}
 */
export async function uploadToS3(presignedUrl, imageFile) {
    const response = await fetch(presignedUrl, {
        method: 'PUT',
        headers: { 'Content-Type': imageFile.type },
        body: imageFile,
    });
    if (!response.ok) {
        throw Object.assign(new Error('S3 업로드에 실패했습니다.'), { response: { status: response.status } });
    }
    return response;
}

/**
 * Read an object from its signed URL.
 * @param {string} presignedUrl
 * @returns {Promise<Blob>}
 */
export async function getFromS3(presignedUrl) {
    try {
        const response = await fetch(presignedUrl, {
            method: "GET",

        });

        if (!response.ok) {
            throw new Error(`S3 불러오기에 실패했습니다. : ${response.status} ${response.statusText}`);
        }

        return await response.blob();
    } catch (error) {
        console.error('이미지 불러오기 실패', error);
        throw error;
    }
}