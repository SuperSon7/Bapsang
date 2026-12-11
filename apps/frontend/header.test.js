const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

function header() {
    const listeners = {};
    const classes = new Set();
    const trigger = { setAttribute: jest.fn(), focus: jest.fn(), contains: node => node === trigger };
    const dropdown = {
        contains: node => node === dropdown,
        classList: {
            contains: name => classes.has(name),
            toggle: (name, open) => open ? classes.add(name) : classes.delete(name)
        }
    };
    const login = {};
    const location = { pathname: '/post/17', search: '?sort=new&tag=rice', hash: '#comments' };
    const document = {
        getElementById: id => ({ 'user-menu-trigger': trigger, 'user-dropdown': dropdown })[id],
        querySelector: () => login,
        addEventListener: (name, listener) => { listeners[name] = listener; }
    };
    trigger.closest = selector => selector === '#user-menu' ? trigger : null;
    const source = fs.readFileSync(path.join(__dirname, 'public/src/shared/component/layout.js'), 'utf8')
        .replace(/^import .*;$/gm, '')
        .replace('fetchLayoutAndInitialize();', '');
    vm.runInNewContext(`${source}\nsetupEventListeners();`, { document, window: { location }, location });
    return { listeners, trigger, dropdown, login, location };
}

test('menu toggles its visible and accessible state; Escape restores trigger focus', () => {
    const { listeners, trigger, dropdown } = header();
    listeners.click({ target: trigger });
    expect(dropdown.classList.contains('show')).toBe(true);
    expect(trigger.setAttribute).toHaveBeenLastCalledWith('aria-expanded', 'true');
    listeners.keydown({ key: 'Escape' });
    expect(dropdown.classList.contains('show')).toBe(false);
    expect(trigger.setAttribute).toHaveBeenLastCalledWith('aria-expanded', 'false');
    expect(trigger.focus).toHaveBeenCalledTimes(1);
    listeners.click({ target: trigger });
    listeners.click({ target: trigger });
    expect(dropdown.classList.contains('show')).toBe(false);
});

test('outside click and focus close the menu', () => {
    const { listeners, trigger, dropdown } = header();
    for (const name of ['click', 'focusin']) {
        listeners.click({ target: trigger });
        listeners[name]({ target: { closest: () => null } });
        expect(dropdown.classList.contains('show')).toBe(false);
        expect(trigger.setAttribute).toHaveBeenLastCalledWith('aria-expanded', 'false');
    }
});

test('login return URL preserves encoded path, query and fragment', () => {
    const { login, location } = header();
    expect(login.href).toBe(`/login?redirect=${encodeURIComponent(location.pathname + location.search + location.hash)}`);
});
