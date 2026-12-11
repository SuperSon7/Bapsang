const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
(async () => {
    const output = 'docs/agent/screenshots/issue-54'; fs.mkdirSync(output, { recursive: true });
    const browser = await chromium.launch({ channel: 'msedge', headless: true });
    try {
        for (const reducedMotion of ['reduce', 'no-preference']) for (const width of [375, 1279, 1280, 1440]) {
            const page = await browser.newPage({ viewport: { width, height: 900 }, reducedMotion });
            await page.goto(`${process.env.UI_BASE || 'http://localhost:3390'}/landing`);
            await page.evaluate(() => document.fonts.ready);
            assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
            for (const control of await page.locator('.landing-header a, .cta-button').all()) {
                const r = await control.boundingBox();
                assert.ok(r.x >= 0 && r.x + r.width <= width && r.height >= 44);
            }
            assert.equal(await page.locator('.cta-button').getAttribute('href'), '/main');
            assert.equal(await page.locator('.hero-content h1').evaluate(el => getComputedStyle(el).color), 'rgb(255, 255, 255)');
            await page.screenshot({ path: `${output}/hero-${reducedMotion}-${width}.png` });
            for (const reveal of await page.locator('.reveal').all()) {
                await reveal.scrollIntoViewIfNeeded();
                await page.waitForFunction(el => getComputedStyle(el).opacity === '1', await reveal.elementHandle());
            }
            await page.evaluate(() => window.scrollTo(0, 0));
            await page.waitForFunction(() => getComputedStyle(document.querySelector('.cta-button')).opacity === '1');
            if (width === 1280 && reducedMotion === 'no-preference') {
                await page.evaluate(() => window.scrollTo(0, 600));
                await page.setViewportSize({ width: 375, height: 900 });
                await page.waitForFunction(() => getComputedStyle(document.querySelector('.cta-button')).visibility === 'visible');
                assert.equal(await page.locator('.cta-button').evaluate(el => getComputedStyle(el).pointerEvents), 'auto');
                await page.evaluate(() => window.scrollTo(0, 0));
            }
            await page.screenshot({ path: `${output}/landing-${reducedMotion}-${width}.png`, fullPage: true });
            await page.locator('.cta-button').click();
            await page.waitForURL('**/main');
            await page.close();
        }
        console.log('PASS: four landing captures, width, 44px controls, heading contrast colors, reduced-motion content, CTA to /main');
    } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
