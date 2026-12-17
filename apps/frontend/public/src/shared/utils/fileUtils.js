const pendingPreviews = new WeakMap();


/**
 * Render a selected image or reset the preview to its default URL.
 * @param {File|null|undefined} file
 * @param {HTMLImageElement} previewImgElement
 * @param {string} defaultSrc
 * @returns {void}
 */
export function renderImagePreview(file, previewImgElement, defaultSrc) {
    // label 요소 찾기 (image-preview의 부모)
    const label = previewImgElement.closest('.image-upload-label');

    if (file) {
        const reader = new FileReader();
        pendingPreviews.set(previewImgElement, reader);
        reader.onload = (event) => {
            if (pendingPreviews.get(previewImgElement) !== reader) return;
            pendingPreviews.delete(previewImgElement);
            previewImgElement.src = event.target.result;
            // 사용자 이미지가 선택되면 default 클래스 제거
            if (label) {
                label.classList.remove('default');
            }
        };
        reader.readAsDataURL(file);
    } else {
        pendingPreviews.delete(previewImgElement);
        if (defaultSrc) previewImgElement.src = defaultSrc;
        else previewImgElement.removeAttribute('src');
        // 기본 이미지 사용 시 default 클래스 추가
        if (label) {
            label.classList.add('default');
        }
    }
}

/**
 * Compare bytes against a binary megabyte limit.
 * @param {File} file
 * @param {number} maxSizeInMB
 * @returns {boolean}
 */
export function isFileSizeValid(file, maxSizeInMB) {
    const maxSizeInBytes = maxSizeInMB * 1024 * 1024;
    return file.size <= maxSizeInBytes;
}