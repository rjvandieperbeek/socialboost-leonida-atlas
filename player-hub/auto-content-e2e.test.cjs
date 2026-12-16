const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const URL = 'https://player-test.socialboost.nl/';

(async () => {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, locale: 'nl-NL' });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  const response = await page.goto(URL, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForTimeout(1200);
  const title = await page.title();
  const body = await page.locator('body').innerText().catch(() => '');
  if (title.includes('Even geduld') || body.includes('Wacht terwijl de aanvraag wordt gecontroleerd')) {
    console.log('GTA VI auto-feed browser check skipped: Cloudflare edge challenge.');
    await browser.close();
    return;
  }

  const homeBlock = page.locator('#sb-auto-content-home');
  await homeBlock.waitFor({ timeout: 30000 });
  const homeText = await homeBlock.innerText();
  assert.match(homeText, /Glitches, Cheats & Updates/);
  assert.ok(await homeBlock.locator('a[href="#/glitches"]').count(), 'homepage feed must link to the native Glitches & Updates route');
  assert.ok(await page.locator('a[href="#/glitches"]').count(), 'navigation must expose the Glitches & Updates route');

  await page.goto(URL + '#/glitches?filter=Glitches', { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.locator('.sb-auto-page').waitFor({ timeout: 30000 });
  assert.ok(await page.locator('.sb-auto-filters a').count() >= 5, 'content filters must be visible');

  await page.locator('.sb-auto-filters a').filter({ hasText: 'GTA Online' }).click();
  await page.locator('.sb-auto-notice').waitFor({ timeout: 10000 });
  assert.match(await page.locator('.sb-auto-notice').innerText(), /nog niet beschikbaar/i);

  await page.goto(URL + '#/glitches?filter=Glitches', { waitUntil: 'domcontentloaded', timeout: 60000 });
  const player = page.locator('.sb-auto-player').first();
  await player.waitFor({ timeout: 30000 });
  assert.equal(await player.locator('iframe').count(), 0, 'video must not load before the visitor clicks');
  await player.locator('button.sb-auto-load-video').click();
  const frame = player.locator('iframe');
  await frame.waitFor({ timeout: 15000 });
  const src = await frame.getAttribute('src');
  assert.match(src || '', /youtube-nocookie\.com\/embed\//, 'video must use the privacy-enhanced embed after an explicit click');

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(URL, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.locator('#sb-auto-content-home').waitFor({ timeout: 30000 });
  const mobile = await page.evaluate(() => ({ width: document.documentElement.scrollWidth, viewport: innerWidth }));
  assert.equal(mobile.width, mobile.viewport, 'mobile homepage feed must not overflow horizontally');
  assert.deepEqual(errors, [], 'GTA VI auto-feed must not produce JavaScript errors');
  console.log(JSON.stringify({ httpStatus: response?.status() ?? null, homepageBlock: true, navigation: true, filters: true, onlineAvailabilityNotice: true, clickToLoadVideo: src, mobile, errors }, null, 2));
  await browser.close();
})().catch(error => { console.error(error); process.exit(1); });
