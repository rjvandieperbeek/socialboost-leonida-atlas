'use strict';

const assert = require('node:assert/strict');
const { chromium } = require('playwright');

const STAGING_URL = 'https://player-test.socialboost.nl/#/premium';
const csrfToken = 'c'.repeat(64);

function jsonResponse(route, status, data, ok = true) {
  return route.fulfill({
    status,
    contentType: 'application/json',
    body: JSON.stringify(ok ? { ok: true, data } : { ok: false, error: data })
  });
}

async function installApiMocks(context, options, calls) {
  // Register at context level so API calls from the host page and any embedded frame
  // are intercepted consistently during the staging browser test.
  await context.route('**/*', async route => {
    const request = route.request();
    const url = new URL(request.url());
    if (!url.pathname.includes('/api/v1/')) return route.continue();
    const path = url.pathname;
    calls.push({ method: request.method(), path, origin: url.origin });
    if (path === '/api/v1/session' && request.method() === 'GET') {
      return jsonResponse(route, 200, {
        authenticated: options.authenticated,
        csrfToken: options.authenticated ? csrfToken : null,
        user: options.authenticated ? { id: 'qa-player', email: 'qa@example.test' } : null
      });
    }
    if (path === '/api/v1/progression/elite' && request.method() === 'GET') {
      return jsonResponse(route, 200, options.progress);
    }
    if (path === '/api/v1/progression/elite/claim' && request.method() === 'POST') {
      assert.equal(request.headers()['x-csrf-token'], csrfToken);
      options.progress.unlocked = true;
      options.progress.unlockedAt = '2026-12-17 10:00:00';
      return jsonResponse(route, 200, options.progress);
    }
    return jsonResponse(route, 404, { code: 'NOT_FOUND', message: 'Unexpected test API request.' }, false);
  });
}

(async () => {
  const browser = await chromium.launch({ headless: true });
  const errors = [];
  try {
    // Guests see the rules and a clear free-account route, but no invented progress.
    {
      const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, locale: 'nl-NL', serviceWorkers: 'block' });
      const page = await context.newPage();
      const calls = [];
      const apiTraffic = [];
      page.on('request', request => { if (request.url().includes('/api/')) apiTraffic.push({ type: 'request', method: request.method(), url: request.url() }); });
      page.on('response', response => { if (response.url().includes('/api/')) apiTraffic.push({ type: 'response', status: response.status(), url: response.url() }); });
      page.on('pageerror', error => errors.push(error.message));
      page.on('requestfailed', request => errors.push('requestfailed: ' + request.method() + ' ' + request.url() + ' — ' + (request.failure()?.errorText || 'unknown')));
      page.on('console', message => { if (message.type() === 'error') errors.push('console: ' + message.text()); });
      await installApiMocks(context, { authenticated: false }, calls);
      // The router mounts the premium view before its asynchronous session check finishes.
      // Wait for that authoritative session response before asserting guest-only UI.
      const sessionResponsePromise = page.waitForResponse(response =>
        response.url().includes('/api/v1/session') && response.request().method() === 'GET',
        { timeout: 15000 }
      );
      const response = await page.goto(STAGING_URL, { waitUntil: 'networkidle', timeout: 60000 });
      assert.equal(response?.status(), 200);
      await page.locator('#sb-premium-page').waitFor({ state: 'visible' });
      await sessionResponsePromise.catch(async error => {
        console.error('Elite session response diagnostic:', JSON.stringify({
          calls,
          apiTraffic,
          pageErrors: errors,
          pageUrl: page.url(),
          premiumVisible: await page.locator('#sb-premium-page').isVisible().catch(() => false),
          sessionText: await page.locator('#sb-elite-error').innerText().catch(() => '')
        }));
        throw error;
      });
      await page.locator('#sb-elite-guest').waitFor({ state: 'visible', timeout: 10000 });
      assert(calls.some(call => call.path.endsWith('/session')), 'guest session must be resolved through the API mock');
      const body = await page.locator('#sb-premium-page').innerText();
      assert.match(body, /Verdien je plek in Leonida/i);
      assert.match(body, /2\.500 XP/);
      assert.match(body, /15 missies/);
      assert.match(body, /3 verschillende categorieën/);
      assert.match(body, /Eenmaal verdiend, altijd van jou/);
      assert.match(body, /Permanente Leonida Elite-status op je account/);
      assert.match(body, /Elite-badge op je openbare spelersprofiel/);
      assert.match(body, /Elite-herkenning bij je Community-inzendingen/);
      assert.doesNotMatch(body, /Extra uitdagingen en unieke rewards|Toegang tot Elite-uitdagingen/i);
      assert.match(body, /geen betaalde XP/i);
      assert.match(body, /GEEN ABONNEMENT/i);
      assert.doesNotMatch(body, /€7,99|Stripe|betaalgegevens|betaalmethoden/i);
      console.log('Elite guest diagnostic:', JSON.stringify({
        calls,
        hidden: await page.locator('#sb-elite-guest').getAttribute('hidden'),
        display: await page.locator('#sb-elite-guest').evaluate(el => getComputedStyle(el).display),
        visibility: await page.locator('#sb-elite-guest').evaluate(el => getComputedStyle(el).visibility),
        text: await page.locator('#sb-elite-guest').innerText().catch(() => '')
      }));
      assert.equal(await page.locator('#sb-elite-guest').isVisible(), true, 'Unauthenticated session should expose the free account CTA');
      assert.equal(await page.locator('#sb-elite-claim').isEnabled(), false);
      // Guests must not see account progress or a fabricated next-step calculation.
      assert.equal(await page.locator('#sb-elite-next-title').innerText(), 'Begin met ontdekken');
      assert.equal(await page.locator('#sb-elite-next-link').getAttribute('href'), '#/map');
      assert.equal(calls.some(call => call.path.includes('stripe')), false);
      const desktop = await page.evaluate(() => {
        // Measure the Elite route itself. The shared GTA shell has an independent,
        // intentionally clipped FB ticker whose off-screen track is not Elite content.
        const root = document.querySelector('#sb-premium-page');
        const rect = root?.getBoundingClientRect();
        return {
          routeWidth: root?.scrollWidth || 0,
          routeClientWidth: root?.clientWidth || 0,
          routeRight: Math.round(rect?.right || 0),
          viewport: innerWidth,
          overflow: Boolean(root && (root.scrollWidth > root.clientWidth + 1 || rect.right > innerWidth + 1))
        };
      });
      console.log('Elite guest desktop layout:', JSON.stringify(desktop));
      assert(desktop.routeWidth > 0, 'Elite route must be mounted before layout validation');
      assert.equal(desktop.overflow, false, 'desktop Elite page content must not overflow horizontally');
      await page.setViewportSize({ width: 390, height: 844 });
      const mobile = await page.evaluate(() => ({
        width: document.documentElement.scrollWidth,
        viewport: innerWidth,
        loginHeight: document.querySelector('.sb-elite-login')?.getBoundingClientRect().height || 0
      }));
      console.log('Elite guest mobile layout:', JSON.stringify(mobile));
      assert(mobile.width <= mobile.viewport, 'mobile Elite page must not overflow horizontally');
      assert(mobile.loginHeight >= 44, 'guest account action must be touch friendly');
      await context.close();
    }

    // Logged-in players see server-authoritative progress, not client-calculated totals.
    {
      const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, locale: 'nl-NL', serviceWorkers: 'block' });
      const page = await context.newPage();
      const calls = [];
      await installApiMocks(context, {
        authenticated: true,
        progress: { xp: 1800, claimedMissions: 10, missionCategories: ['Ontdekken','Verzamelen'], eligible: false, unlocked: false }
      }, calls);
      await page.goto(STAGING_URL, { waitUntil: 'networkidle', timeout: 60000 });
      await page.locator('#sb-elite-progress-grid').waitFor({ state: 'visible' });
      assert.match(await page.locator('#sb-elite-xp-value').innerText(), /1\.800 \/ 2\.500/);
      assert.match(await page.locator('#sb-elite-missions-value').innerText(), /10 \/ 15/);
      assert.match(await page.locator('#sb-elite-categories-value').innerText(), /2 \/ 3/);
      assert.equal(await page.locator('#sb-elite-overall-percent').innerText(), '69%', 'overall progress must reflect the three live criteria');
      assert.equal(await page.locator('[data-elite-step="xp"]').evaluate(el => el.classList.contains('is-complete')), false);
      assert.equal(await page.locator('[data-elite-step="xp"]').evaluate(el => el.classList.contains('is-current')), true);
      assert.equal(await page.locator('[data-elite-step="missions"]').evaluate(el => el.classList.contains('is-current')), false);
      assert.equal(await page.locator('#sb-elite-claim').isEnabled(), false);
      assert.equal(await page.locator('#sb-elite-next-title').innerText(), 'Verdien nog 700 XP');
      assert.equal(await page.locator('#sb-elite-next-link').getAttribute('href'), '#/map');
      assert.equal(calls.some(call => call.path.includes('stripe')), false);
      await context.close();
    }

    // The exact threshold unlocks a one-time claim; the server records permanent status.
    {
      const context = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'nl-NL', serviceWorkers: 'block' });
      const page = await context.newPage();
      const calls = [];
      await installApiMocks(page, {
        authenticated: true,
        progress: { xp: 2500, claimedMissions: 15, missionCategories: ['Challenges','Gidsen','Ontdekken'], eligible: true, unlocked: false }
      }, calls);
      // The upstream GTA shell injects first-visit informational dialogs independently
      // of the Player Hub. Prevent only those shell-owned overlays in this isolated app test.
      await page.addInitScript(() => {
        const originalShowModal = HTMLDialogElement.prototype.showModal;
        HTMLDialogElement.prototype.showModal = function () {
          if (this.matches('.spoiler-ask, .collab-note')) return;
          return originalShowModal.call(this);
        };
      });
      await page.goto(STAGING_URL, { waitUntil: 'networkidle', timeout: 60000 });
      await page.locator('#sb-elite-claim').waitFor({ state: 'visible' });
      // The upstream shell may show several independent first-visit dialogs over the app.
      // Close shell-owned dialogs, but never dismiss a dialog belonging to the Elite route itself.
      await page.evaluate(() => {
        const elite = document.querySelector('#sb-premium-page');
        document.querySelectorAll('dialog[open]').forEach(dialog => {
          if (!elite || !elite.contains(dialog)) dialog.close();
        });
      });
      await page.waitForFunction(() => {
        const button = document.querySelector('#sb-elite-claim');
        return button && !button.disabled;
      }, { timeout: 15000 });
      assert.equal(await page.locator('#sb-elite-claim').isEnabled(), true);
      assert.equal(await page.locator('#sb-elite-next-title').innerText(), 'Alle doelen behaald');
      assert.equal(await page.locator('#sb-elite-next-link').getAttribute('href'), '#sb-elite-claim');
      const before = await page.evaluate(() => ({ width: document.documentElement.scrollWidth, viewport: innerWidth, button: document.querySelector('#sb-elite-claim').getBoundingClientRect().height }));
      assert(before.width <= before.viewport, 'mobile Elite page must not overflow horizontally');
      assert(before.button >= 44, 'Elite claim target must be touch friendly');
      await page.locator('#sb-elite-claim').click();
      // The claim handler awaits the server and then re-renders the permanent unlocked state.
      // Wait for that asynchronous UI update instead of asserting immediately after the click.
      await page.waitForFunction(() => document.querySelector('#sb-elite-status-title')?.textContent?.trim() === 'LEONIDA ELITE · VRIJGESPEELD', { timeout: 10000 });
      assert.match(await page.locator('#sb-elite-status-title').innerText(), /LEONIDA ELITE · VRIJGESPEELD/);
      assert.match(await page.locator('#sb-elite-status-message').innerText(), /permanent verdiend/i);
      assert.equal(await page.locator('#sb-elite-claim').isVisible(), false);
      assert(calls.some(call => call.method === 'POST' && call.path === '/api/v1/progression/elite/claim'));
      assert.equal(calls.some(call => call.path.includes('stripe')), false);
      await context.close();
    }

    assert.deepEqual(errors, [], 'Elite page must not produce browser errors');
    console.log('Leonida Elite tests passed: free status, XP threshold, 15 claimed missions, three categories, permanent server claim and mobile layout.');
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exit(1); });
