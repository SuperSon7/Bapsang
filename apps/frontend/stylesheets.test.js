const fs = require('node:fs');
const path = require('node:path');
const { parseHTML } = require('linkedom');

const root = path.join(__dirname, 'public');
const globalCss = '/global.css';
const header = '/src/shared/component/header/header.css';
const footer = '/src/shared/component/footer/footer.css';
const toast = '/src/shared/component/toast/toast.css';
const prompt = '/src/features/auth/protectedAction.css';
const editor = '/src/features/posts/pages/editorState.css';
const font = 'https://fonts.googleapis.com/css2?family=Gowun+Batang:wght@700&family=Noto+Serif+KR:wght@600&family=Nanum+Pen+Script&family=Noto+Sans+KR:wght@400;500&display=swap';

// Expected leaf sheets in cascade order on #101, including the former JS-inserted prompt.
const pages = [
    ['/index', [globalCss, header, footer, '/index.css', prompt]],
    ['/ruined', [globalCss, header, footer, '/ruined.css', prompt]],
    ['/ruined-detail', [globalCss, header, footer, '/ruined-detail.css', toast, prompt]],
    ['/landing', [font, globalCss, footer, '/landing.css']],
    ['/src/features/user/pages/profile/public-profile', [globalCss]],
];
for (const page of [
    '/src/features/auth/pages/login/login', '/src/features/auth/pages/signup/signup',
    '/src/features/auth/pages/settings/update-password', '/src/features/user/pages/profile/user',
    '/src/features/posts/pages/detail/post', '/src/features/posts/pages/create/create-post',
    '/src/features/posts/pages/edit/update-post',
]) {
    const prefix = page.endsWith('-post') ? [editor] : [];
    pages.push([page, [...prefix, globalCss, header, footer, page + '.css', toast, prompt]]);
}

function leafStylesheets(url) {
    if (url.origin !== 'https://fixture.test') return [url.href];
    const css = fs.readFileSync(path.join(root, url.pathname), 'utf8');
    const imports = [...css.matchAll(/^@import\s+["']([^"']+)["'];/gm)];
    if (!imports.length) return [url.pathname];
    return imports.flatMap(([, href]) => leafStylesheets(new URL(href, url)));
}

test.each(pages)('%s uses at most two links and preserves stylesheet order', (page, expected) => {
    const html = fs.readFileSync(path.join(root, page + '.html'), 'utf8');
    const { document } = parseHTML(html);
    const links = [...document.querySelectorAll('link[rel="stylesheet"]')];
    expect(links).toHaveLength(expected.length === 1 ? 1 : 2);
    const order = links.flatMap(link => leafStylesheets(new URL(link.getAttribute('href'), 'https://fixture.test' + page)));
    expect(order).toEqual(expected);
});
