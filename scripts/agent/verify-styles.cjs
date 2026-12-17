const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const output = process.env.STYLE_CAPTURES || 'docs/agent/screenshots/issue-73';
const pages = {
    feed: '/', landing: '/landing', ruined: '/ruined', redirect: '/ruined-detail?id=missing',
    login: '/login', signup: '/signup', profile: '/user/me', public: '/user/other',
    password: '/password', create: '/post', edit: '/post/post-021/edit', detail: '/post/post-021',
};

async function prepare(page) {
    // The image-free post-021 summary and detail from #62's offline dataset.
    const author = { nickname: '누룽지언니', authorProfileUrl: null };
    const user = { id: 'B', nickname: author.nickname, email: 'fixture@example.invalid' };
    const post = {
        postId: 'post-021', title: '사진 찍기 전에 먹은 간장비빔밥', createdAt: '2026-12-01T08:21:00.000000',
        author, stats: { likeCount: 0, commentCount: 0, viewCount: 1 },
    };
    const detail = {
        ...post, updatedAt: post.createdAt, stats: { ...post.stats, isLiked: false },
        contentDetail: { content: '따뜻한 밥에 간장과 참기름만 둘렀어요.', postImageUrl: null },
    };
    await page.clock.setFixedTime(new Date('2026-12-17T03:00:00Z'));
    await page.addInitScript(profile => {
        localStorage.setItem('accessToken', 'fixture');
        localStorage.setItem('currentUser', JSON.stringify(profile));
    }, user);
    await page.route('**/api/v1/**', route => {
        const pathname = new URL(route.request().url()).pathname;
        let data = { items: [], hasMore: false };
        if (pathname.endsWith('/users/me')) data = user;
        if (pathname.endsWith('/posts/' + post.postId)) data = detail;
        if (pathname.endsWith('/posts')) data = { items: [post], hasMore: false };
        return route.fulfill({ json: data });
    });
}

async function captureStates(browser, base, dir) {
    const files = [];
    fs.mkdirSync(dir, { recursive: true });
    for (const width of [375, 1440]) {
        for (const [name, url] of Object.entries(pages)) {
            const page = await browser.newPage({ viewport: { width, height: 900 }, reducedMotion: 'reduce' });
            const errors = [];
            page.on('pageerror', error => errors.push(error.message));
            const capture = async (state, fullPage = false) => {
                const file = `${state}-${width}.png`;
                // Repaint after layout/overlays have settled. Opacity keeps the active element focused.
                await page.evaluate(async () => {
                    const root = document.documentElement;
                    const original = root.style.opacity;
                    const frame = () => new Promise(resolve => requestAnimationFrame(resolve));
                    root.style.opacity = '0';
                    await frame(); await frame();
                    root.style.opacity = original;
                    await frame(); await frame();
                });
                const options = { fullPage, animations: 'disabled', caret: 'hide' };
                let previous = await page.screenshot(options);
                // Wait for two identical paints before comparing different servers.
                for (let attempt = 0; attempt < 5; attempt++) {
                    const next = await page.screenshot(options);
                    if (previous.equals(next)) {
                        fs.writeFileSync(path.join(dir, file), next);
                        break;
                    }
                    assert.ok(attempt < 4, file + ' did not settle');
                    previous = next;
                }
                files.push(file);
            };
            try {
                await prepare(page);
                await page.goto(base + url);
                if (name === 'redirect') await page.waitForURL('**/ruined');
                if (name !== 'landing' && name !== 'public') await page.locator('.navbar').waitFor();
                await page.waitForLoadState('networkidle');
                await page.evaluate(() => document.fonts.ready);
                await page.addStyleTag({ content: '*,*::before,*::after { animation: none !important; transition: none !important; scroll-behavior: auto !important; }' });
                await capture(name, true);
                if (name === 'login') {
                    // The default export is also available on the pre-migration baseline.
                    const toast = await page.evaluateHandle(async () => (await import('/src/shared/component/toast/toast.js')).default);
                    await toast.evaluate(api => api.error('검증용 안내', 60000));
                    await page.locator('.toast.show').waitFor();
                    await capture('toast');
                    await toast.evaluate(api => { api.clearAll(); api.confirm('확인', '계속하시겠어요?'); });
                    await page.locator('.confirm-modal.show').waitFor();
                    await page.locator('.toast').waitFor({ state: 'detached' });
                    await capture('confirm');
                }
                if (name === 'edit') {
                    await page.locator('#title').fill('   ');
                    await page.locator('button[type=submit]').click();
                    await page.locator('#title-error').waitFor();
                    await page.mouse.move(0, 0);
                    await capture('editor-invalid');
                }
                if (name === 'feed') {
                    await page.locator('.post-card-inner').first().click();
                    await page.locator('#post-modal[open]').waitFor();
                    await capture('preview');
                    await page.keyboard.press('Escape');
                    await page.evaluate(() => { localStorage.removeItem('currentUser'); localStorage.removeItem('accessToken'); });
                    await page.locator('.create-post-btn').click();
                    await page.locator('.login-prompt[open]').waitFor();
                    await capture('prompt');
                }
                assert.deepEqual(errors, [], url);
            } finally { await page.close(); }
        }
    }
    return files;
}

(async () => {
    const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--disable-gpu'] });
    try {
        const candidate = path.join(output, 'candidate');
        const files = await captureStates(browser, process.env.UI_BASE || 'http://localhost:3388', candidate);
        if (process.env.UI_BASELINE) {
            const baseline = path.join(output, 'baseline');
            await captureStates(browser, process.env.UI_BASELINE, baseline);
            const differences = [];
            for (const name of files) {
                const original = fs.readFileSync(path.join(baseline, name));
                if (!original.equals(fs.readFileSync(path.join(candidate, name)))) differences.push(name);
            }
            assert.equal(differences.length, 0, 'PNG files differ: ' + differences.join(', '));
            console.log(`PASS: ${files.length} matching PNG pairs at 375 and 1440px`);
        } else { console.log(`PASS: ${files.length} page and interaction captures at 375 and 1440px`); }
    } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
