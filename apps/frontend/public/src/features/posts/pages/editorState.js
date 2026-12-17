/**
 * Bind field feedback and guard against a second pending submit.
 * @param {HTMLFormElement} form
 * @returns {{begin: () => boolean, message: (text: string) => void, finish: () => void}}
 */
export function editorState(form) {
    form.noValidate = true;
    const status = document.createElement('p');
    status.className = 'editor-status';
    status.setAttribute('role', 'status');
    form.append(status);
    const fields = ['title', 'content'].map(id => {
        const input = form.querySelector(`#${id}`);
        const error = document.createElement('p');
        error.id = `${id}-error`;
        error.className = 'editor-error';
        input.setAttribute('aria-describedby', error.id);
        input.after(error);
        return { input, error, limit: id === 'title' ? 100 : 10000 };
    });
    let pending = false;
    return {
        begin() {
            if (pending) return false;
            let invalid;
            for (const { input, error, limit } of fields) {
                const message = !input.value.trim() ? '필수 항목을 입력해 주세요.' : input.value.length > limit ? `${limit}자 이내로 입력해 주세요.` : '';
                error.textContent = message;
                input.setAttribute('aria-invalid', String(Boolean(message)));
                if (message && !invalid) invalid = input;
            }
            if (invalid) { invalid.focus(); return false; }
            pending = true;
            form.setAttribute('aria-busy', 'true');
            form.querySelector('[type="submit"]').disabled = true;
            status.textContent = '저장 준비 중이에요…';
            return true;
        },
        message(text) { status.textContent = text; },
        finish() {
            pending = false;
            form.setAttribute('aria-busy', 'false');
            form.querySelector('[type="submit"]').disabled = false;
        },
    };
}
