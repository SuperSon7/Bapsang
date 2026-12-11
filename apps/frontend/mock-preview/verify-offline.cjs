const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');

async function verify(browser, viewport) {
  const context = await browser.newContext({ viewport, offline: true, hasTouch: viewport.width === 375 });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('requestfailed', request => errors.push(request.url()));
  page.on('request', request => { if (/^https?:/.test(request.url())) errors.push(request.url()); });
  try {
    await page.goto(pathToFileURL(path.join(__dirname, 'index.html')).href);
    const posts = page.locator('#posts button');
    const roots = page.locator('#comments > li');
    assert.equal(await posts.count(), 20);
    assert.equal(await roots.count(), 20);
    assert.equal(await posts.first().getAttribute('id'), 'open-post-022');
    assert.ok(await page.locator('#photo').evaluate(image => image.complete && image.naturalWidth > 0));
    await page.locator('#more-comments').click();
    assert.equal(await roots.count(), 22);
    assert.deepEqual((await roots.evaluateAll(nodes => nodes.map(n => n.dataset.commentId))).slice(19), ['comment-003', 'comment-002', 'comment-001']);
    assert.ok(await page.locator('#more-comments').isHidden());
    for (const size of [40, 60, 80, 100, 120, 122]) {
      await page.locator('#more-posts').click();
      assert.equal(await posts.count(), size);
    }
    const ids = await posts.evaluateAll(nodes => nodes.map(n => n.id));
    assert.equal(new Set(ids).size, 122);
    assert.deepEqual(ids.slice(19, 23), ['open-post-003', 'open-post-002', 'open-post-001', 'open-post-200']);
    assert.equal(ids.at(-1), 'open-post-101');
    assert.ok(await page.locator('#more-posts').isHidden());

    await page.locator('#open-post-021').click();
    assert.ok(await page.locator('#no-photo').isVisible() && await page.locator('#no-comments').isVisible());
    await page.locator('#month').selectOption('2026-11');
    await page.locator('#author').selectOption('B');
    assert.ok(await page.locator('#no-posts').isVisible() && await page.locator('#detail').isHidden());
    await page.locator('#author').selectOption('A');
    assert.equal(await posts.first().getAttribute('id'), 'open-post-001');

    await page.locator('#author').selectOption('');
    await page.locator('#month').selectOption('2026-07');
    assert.equal(await posts.count(), 10);
    await page.locator('#author').selectOption('I');
    assert.equal(await posts.count(), 1);
    await page.locator('#open-post-161').click();
    assert.match(await page.locator('#title').innerText(), /녹두 닭죽/);
    const followUp = page.locator('[data-comment-id="comment-161"] [data-comment-id="reply-161"] [data-comment-id="reply-161-follow"]');
    assert.match(await followUp.innerText(), /녹두알/);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    assert.deepEqual(errors, []);
    console.log(viewport.width + 'px: 7 feed pages, 2 comment pages, empty states, author/month filters and nested conversation passed offline.');
  } finally {
    await context.close();
  }
}

async function main() {
  const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL });
  try {
    await verify(browser, { width: 1280, height: 900 });
    await verify(browser, { width: 375, height: 812 });
  } finally {
    await browser.close();
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
