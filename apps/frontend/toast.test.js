const { parseHTML } = require('linkedom');
const browserModules = require('./test/browser-modules.cjs');

let document, toast;
beforeEach(async () => {
    jest.useFakeTimers();
    ({ document } = parseHTML('<html><body></body></html>'));
    const window = {};
    const load = browserModules({ document, window, setTimeout, clearTimeout });
    ({ toast } = await load('/src/shared/component/toast/toast.js'));
    expect(window).not.toHaveProperty('toast');
});
afterEach(() => jest.useRealTimers());

test.each([['success', 3000], ['error', 4000], ['warning', 3500], ['info', 3000]])(
    '%s shows the message and disappears after its default duration', (type, duration) => {
        toast[type]('밥상 안내');
        const item = document.querySelector('#toast-container .toast.' + type);
        expect(item.querySelector('.toast-message').textContent).toBe('밥상 안내');
        jest.advanceTimersByTime(10);
        expect(item.classList.contains('show')).toBe(true);
        jest.advanceTimersByTime(duration - 11);
        expect(item.classList.contains('hide')).toBe(false);
        jest.advanceTimersByTime(1);
        expect(item.classList.contains('hide')).toBe(true);
        jest.advanceTimersByTime(300);
        expect(document.querySelector('.toast')).toBeNull();
    }
);

test.each([['confirm', true], ['cancel', false], ['Escape', false], ['backdrop', false]])(
    'confirmation resolves %s and removes the dialog', async (action, expected) => {
        const result = toast.confirm('로그아웃', '정말 로그아웃하시겠습니까?', { confirmText: '로그아웃' });
        jest.advanceTimersByTime(10);
        const dialog = document.querySelector('.confirm-modal.show');
        expect(dialog.querySelector('.confirm-btn-confirm').textContent).toBe('로그아웃');
        expect(dialog.querySelector('.confirm-btn-cancel').textContent).toBe('취소');
        if (action === 'Escape') {
            const event = new document.defaultView.Event('keydown');
            event.key = 'Escape';
            document.dispatchEvent(event);
        } else {
            dialog.querySelector(action === 'backdrop' ? '.confirm-backdrop' : '.confirm-btn-' + action).click();
        }
        jest.advanceTimersByTime(300);
        await expect(result).resolves.toBe(expected);
        expect(document.querySelector('.confirm-modal')).toBeNull();
    }
);
