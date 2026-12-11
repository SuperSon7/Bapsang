const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
(async () => {
    const output = 'docs/agent/screenshots/issue-52'; fs.mkdirSync(output, { recursive: true });
    const browser = await chromium.launch({ channel: 'msedge', headless: true });
    try {
        for (const width of [375, 1279, 1280, 1440]) {
            const page = await browser.newPage({ viewport: { width, height: 900 } });
            let meCalls = 0;
            await page.route('**/api/v1/users/me', route => { meCalls++; return route.fulfill({ json: { email: 'must-not-show@example.invalid' } }); });
            const base = process.env.UI_BASE || 'http://localhost:3390';
            await page.goto(`${base}/user/another-user`);
            assert.equal(await page.locator('h1').textContent(), '공개 프로필');
            assert.equal(await page.locator('input, form').count(), 0);
            assert.equal(meCalls, 0);
            await page.screenshot({ path: `${output}/public-profile-${width}.png` });
            await page.goto(`${base}/ruined`);
            await page.locator('.navbar').waitFor();
            assert.equal(await page.locator('.ruined-card').count(), 0);
            assert.equal(await page.locator('#splash-screen').count(), 0);
            assert.equal(await page.locator('.logo span').evaluate(el => getComputedStyle(el).transform), 'none');
            assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
            await page.screenshot({ path: `${output}/ruined-${width}.png` });
            await page.emulateMedia({ reducedMotion: 'reduce' });
            assert.equal(await page.locator('.logo span').evaluate(el => getComputedStyle(el).transitionDuration), '0s');
            await page.evaluate(() => { const card = document.createElement('div'); card.className = 'ruined-card chaos-shake'; document.querySelector('main').appendChild(card); });
            assert.equal(await page.locator('.ruined-card').evaluate(el => getComputedStyle(el).animationName), 'none');
            await page.goto(`${base}/ruined-detail?id=ruined-1`);
            await page.waitForURL('**/ruined');
            await page.close();
        }
        console.log('PASS: eight captures, public profile makes no users/me call, no fabricated ruined cards or blocking splash, missing detail returns to list');
    } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
