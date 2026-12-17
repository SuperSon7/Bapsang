import { normalizeApiError } from '/src/core/api/apiError.js';
import { getPresignTempUrl, getPresignUrl, uploadToS3 } from './imageApi.js';
import { isFileSizeValid } from './fileUtils.js';

/**
 * @typedef {'POST_IMAGE'|'PROFILE'|'TEMP'} ImageKind
 */
const policies = {
    POST_IMAGE: { category: 'POST_IMAGE', presign: getPresignUrl, limitMiB: 10 },
    PROFILE: { category: 'PROFILE_IMAGE', presign: getPresignUrl, limitMiB: 10 },
    TEMP: { category: 'TEMP_PROFILE_IMAGE', presign: getPresignTempUrl, limitMiB: 10 },
};
/**
 * @typedef {Error & {stage: 'validate', kind: 'validation', code: 'IMAGE_TYPE'|'IMAGE_SIZE', status: null, limitMiB: number}} ImageValidationError
 */
const allowedTypes = new Set(['image/png', 'image/jpeg', 'image/jpg', 'image/webp']);
const prepareMessage = '이미지 업로드 준비에 실패했습니다. (파일 크기/타입 확인)';
const uploadMessage = '이미지 업로드 오류, 다시 시도해 주세요.';

/**
 * Validate browser MIME and byte size before requesting an upload.
 * @param {File|null|undefined} file
 * @param {ImageKind} kind
 * @returns {ImageValidationError|null}
 */
export function imageValidationError(file, kind) {
    const { limitMiB } = policies[kind];
    let message, code;
    if (!file || !allowedTypes.has(file.type)) {
        message = 'PNG, JPEG, WebP 이미지만 업로드할 수 있습니다.';
        code = 'IMAGE_TYPE';
    } else if (!isFileSizeValid(file, limitMiB)) {
        message = `파일 크기는 ${limitMiB} MB를 초과할 수 없습니다.`;
        code = 'IMAGE_SIZE';
    } else {
        return null;
    }
    return Object.assign(new Error(message), { stage: 'validate', kind: 'validation', code, status: null, limitMiB });
}

/**
 * Resolve with the object key after both presign and PUT succeed.
 * @param {File} file
 * @param {{kind: ImageKind, onStage?: (stage: 'prepare'|'upload') => void}} options
 * @returns {Promise<string>}
 */
export async function uploadImage(file, { kind, onStage }) {
    const invalid = imageValidationError(file, kind);
    if (invalid) throw invalid;
    const { presign, category } = policies[kind];
    onStage?.('prepare');
    let result;
    try {
        result = await presign(file.name, file.type, file.size, category);
    } catch (error) {
        const details = normalizeApiError(error, { default: prepareMessage });
        throw Object.assign(new Error(details.message), details, { stage: 'prepare' });
    }
    if (typeof result?.presignedUrl !== 'string' || !result.presignedUrl.trim()
        || typeof result?.objectKey !== 'string' || !result.objectKey.trim()) {
        throw Object.assign(new Error(prepareMessage), {
            stage: 'prepare', kind: 'server', status: null, code: 'INVALID_PRESIGN_RESPONSE',
        });
    }
    onStage?.('upload');
    try {
        await uploadToS3(result.presignedUrl, file);
    } catch (error) {
        const details = normalizeApiError(error, { default: uploadMessage });
        throw Object.assign(new Error(details.message), details, { stage: 'upload' });
    }
    return result.objectKey;
}
