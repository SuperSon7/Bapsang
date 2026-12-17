import { imageValidationError } from '/src/shared/utils/uploadImage.js';
import { renderImagePreview } from '/src/shared/utils/fileUtils.js';

/**
 * Bind file selection and keep the existing photo separate from the new file.
 * @param {HTMLFormElement} form
 * @param {(error: import('../../../shared/utils/uploadImage.js').ImageValidationError) => void} warn
 * @returns {{readonly file: File|undefined, showExisting: (url: string|null) => void}}
 */
export function mountPostPhoto(form, warn) {
    const input = form.querySelector('input[type=file]');
    const preview = form.querySelector('#image-preview, #preview-image');
    const placeholder = preview.getAttribute('src');
    const newSection = form.querySelector('#new-image-preview');
    const currentSection = form.querySelector('#current-image-section');
    const currentImage = form.querySelector('#current-image');

    function displaySelection(file) {
        renderImagePreview(file, preview, placeholder);
        if (newSection) newSection.style.display = file ? 'block' : 'none';
        if (currentSection) {
            currentSection.style.display = !file && currentImage.getAttribute('src') ? 'block' : 'none';
        }
    }

    function resetSelection() {
        input.value = '';
        displaySelection(null);
    }

    input.addEventListener('change', () => {
        const file = input.files[0];
        if (!file) return resetSelection();
        const invalid = imageValidationError(file, 'POST_IMAGE');
        if (invalid) {
            resetSelection();
            warn(invalid);
            return;
        }
        displaySelection(file);
    });
    form.querySelector('#remove-new-image')?.addEventListener('click', resetSelection);

    return {
        get file() { return input.files[0]; },
        showExisting(url) {
            if (url) {
                currentImage.src = url;
                currentSection.style.display = input.files[0] ? 'none' : 'block';
            }
        },
    };
}
