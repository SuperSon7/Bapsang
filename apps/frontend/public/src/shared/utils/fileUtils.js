const pendingPreviews = new WeakMap();


/**
 * File 객체를 읽어 <img> 태그에 미리보기를 렌더링
 * @param {File} file - input에서 선택한 파일 객체
 * @param {HTMLImageElement} previewImgElement - 미리보기를 표시할 <img> 요소
 * @param {string} defaultSrc - 파일이 없거나 취소 됐을 때 표시할 기본 이미지 경로
 * */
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
 * 파일크기가 최대 용량을 초과하는지 검사
 * @param {File} file - 검사할 파일 객체
 * @param {number} maxSizeInMB - 최대 허용 용량{MB 단위}
 * @return {boolean} - 유효하면 true, 초과하면 false
 * */
export function isFileSizeValid(file, maxSizeInMB) {
    const maxSizeInBytes = maxSizeInMB * 1024 * 1024;
    return file.size <= maxSizeInBytes;
}