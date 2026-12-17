'use strict';

const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const URL = 'https://player-test.socialboost.nl/';

// A first-visit collaborator dialog and privacy banner can cover the app. Dismiss
// them before testing real controls; otherwise Playwright can wait on an obscured click.
const mark = (step) => console.log('[content-e2e] ' + step);
const watchdog = setTimeout(() => {
  console.error('GTA VI content browser test exceeded 180 seconds; terminating to prevent a stuck staging build.');
  process.exit(124);
}, 120000);

(async () => {
  let browser;
  try {
    browser = await chromium.launch({ headless: true });
    const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, locale: 'nl-NL' });
    page.setDefaultTimeout(10000);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    page.setDefaultNavigationTimeout(20000);
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));

    async function navigate(url) {
      const response = await page.goto(url, { waitUntil: 'commit', timeout: 20000 });
      // Do not make DOMContentLoaded depend on every deferred/third-party resource.
      // The next assertions wait for the actual app-owned content block and route.
      await page.waitForTimeout(900);
      const title = await page.title().catch(() => '');
      const body = await page.locator('body').innerText({ timeout: 5000 }).catch(() => '');
      if (title.includes('Even geduld') || body.includes('Wacht terwijl de aanvraag wordt gecontroleerd')) {
        throw new Error('Cloudflare edge challenge blocked the content browser check; live feed verification is inconclusive.');
      }
      return response;
    }

    async function dismissFirstVisitOverlays() {
      const continueButton = page.getByRole('button', { name: /^Continue$/i }).first();
      if (await continueButton.isVisible().catch(() => false)) {
        await continueButton.evaluate(button => button.click());
        await page.waitForTimeout(250);
      }
      const necessaryButton = page.getByRole('button', { name: /Alleen noodzakelijk/i }).first();
      if (await necessaryButton.isVisible().catch(() => false)) {
        await necessaryButton.evaluate(button => button.click());
        await page.waitForTimeout(250);
      }
      // The spoiler notice is shown after the intro finishes; closing it with
      // Continue also triggers the app's normal first-visit setup flow.
      for (const selector of ['dialog.spoiler-ask[open]', 'dialog.collab-note[open]']) {
        const dialog = page.locator(selector);
        if (await dialog.isVisible().catch(() => false)) {
          const action = dialog.getByRole('button', { name: /^Continue$/i });
          if (await action.isVisible().catch(() => false)) {
            await action.evaluate(button => button.click());
            await page.waitForTimeout(350);
          }
        }
      }
    }

    mark('open homepage');
    const response = await navigate(URL);
    await dismissFirstVisitOverlays();
    mark('first-visit overlays dismissed');

    const homeBlock = page.locator('#sb-auto-content-home');
    try {
      await homeBlock.waitFor({ state: 'visible', timeout: 15000 });
    } catch (error) {
      const diagnostic = await page.evaluate(() => ({
        hash: location.hash,
        title: document.title,
        homeSlotCount: document.querySelectorAll('[data-sb-auto-home-slot]').length,
        homeBlockCount: document.querySelectorAll('#sb-auto-content-home').length,
        autoContentLoaded: !!window.SocialBoostAutoContent,
        scripts: [...document.scripts].map(script => script.src).filter(src => /(?:home|auto-content)\.js/.test(src)),
        homeText: (document.querySelector('#view')?.innerText || '').slice(0, 900)
      }));
      throw new Error('Homepage content block diagnostic: ' + JSON.stringify(diagnostic) + ' | ' + error.message);
    }
    mark('homepage content block visible');
    const homeText = await homeBlock.innerText();
    assert.match(homeText, /Glitches, Cheats & Updates/);
    assert.ok(await homeBlock.locator('a[href="#/glitches"]').count(), 'homepage feed must link to the native Glitches & Updates route');
    // The sidebar can be collapsed on first load, so visibility is not a valid
    // navigation assertion here. Verify the native destination exists; the
    // homepage link and the route smoke test below verify that it is reachable.
    const desktopGlitchesLink = page.locator('#sidebar a[data-route="glitches"][href="#/glitches"]');
    assert.equal(await desktopGlitchesLink.count(), 1, 'GTA 6 HQ must register Glitches & Updates in its native navigation');
    assert.equal(await desktopGlitchesLink.getAttribute('href'), '#/glitches');

    mark('open glitches route');
    mark('reload glitches route for video');
    await navigate(URL + '#/glitches?filter=Glitches');
    await page.locator('.sb-auto-page').waitFor({ state: 'visible', timeout: 15000 });
    // The HQ shell's animated entry splash can remain above the page after route
    // rendering. Wait for the real overlay to leave before exercising a control.
    await page.locator('#splash').waitFor({ state: 'hidden', timeout: 15000 });
    await dismissFirstVisitOverlays();
    assert.ok(await page.locator('.sb-auto-filters a').count() >= 5, 'content filters must be visible');
    mark('glitches route and filters visible');

    mark('select GTA Online filter');
    const onlineFilter = page.locator('.sb-auto-filters a').filter({ hasText: 'GTA Online' });
    await onlineFilter.waitFor({ state: 'visible', timeout: 10000 });
    await onlineFilter.evaluate(el => el.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' }));
    await onlineFilter.click({ timeout: 10000 });
    await page.locator('.sb-auto-notice').waitFor({ state: 'visible', timeout: 10000 });
    assert.match(await page.locator('.sb-auto-notice').innerText(), /nog niet beschikbaar/i);

    await navigate(URL + '#/glitches?filter=Glitches');
    const player = page.locator('.sb-auto-player').first();
    await player.waitFor({ state: 'visible', timeout: 15000 });
    assert.equal(await player.locator('iframe').count(), 0, 'video must not load before the visitor clicks');
    mark('load privacy-first video after click');
    await player.locator('button.sb-auto-load-video').click();
    const frame = player.locator('iframe');
    await frame.waitFor({ state: 'attached', timeout: 10000 });
    const src = await frame.getAttribute('src');
    assert.match(src || '', /youtube-nocookie\.com\/embed\//, 'video must use the privacy-enhanced embed after an explicit click');

    mark('check mobile Characters navigation');
    await page.setViewportSize({ width: 390, height: 844 });
    await navigate(URL);
    await page.locator('#splash').waitFor({ state: 'hidden', timeout: 15000 });
    const menuToggle = page.locator('#menu-toggle');
    await menuToggle.waitFor({ state: 'visible', timeout: 10000 });
    await menuToggle.click();
    const mobileNav = page.locator('#nav');
    await mobileNav.waitFor({ state: 'visible', timeout: 5000 });
    const charactersLink = mobileNav.locator('a[href="#/characters"][data-route="characters"]');
    await charactersLink.waitFor({ state: 'visible', timeout: 10000 });
    await charactersLink.click();
    await page.waitForFunction(() => document.body.dataset.page === 'characters', null, { timeout: 15000 });
    await page.getByRole('heading', { name: 'Characters', exact: true }).waitFor({ state: 'visible', timeout: 10000 });
    assert.equal(await page.locator('.load-error').count(), 0, 'Characters route must not show a wiki load error');
    mark('mobile Characters route rendered after menu click');

    await navigate(URL);
    const mobile = await page.evaluate(() => ({ width: document.documentElement.scrollWidth, viewport: innerWidth }));
    assert.equal(mobile.width, mobile.viewport, 'mobile homepage feed must not overflow horizontally');
    assert.deepEqual(errors, [], 'GTA VI auto-feed must not produce JavaScript errors');
    console.log(JSON.stringify({ httpStatus: response?.status() ?? null, homepageBlock: true, navigation: true, filters: true, onlineAvailabilityNotice: true, clickToLoadVideo: src, mobile, errors }, null, 2));
  } finally {
    if (browser) await browser.close().catch(() => {});
    clearTimeout(watchdog);
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
