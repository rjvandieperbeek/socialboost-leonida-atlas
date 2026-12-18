'use strict';

const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');

async function startLocalHarness() {
  const server = http.createServer((request, response) => {
    const pathname = new URL(request.url, 'http://127.0.0.1').pathname;
    if (pathname === '/') {
      response.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
      response.end(`<!doctype html><html lang="nl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Leonida+ test harness</title><link rel="stylesheet" href="/players.css"><style>html,body{margin:0;min-height:100%;background:#080713;color:#f7f3f7}</style></head><body><main id="app"></main><script>window.view=document.getElementById('app');window.state={wiki:{categories:[],achievements:[]}};window.EXTRA_PAGES={};window.UserStore={get:(_key,fallback)=>fallback};</script><script src="/players.js"></script></body></html>`);
      return;
    }
    if (pathname === '/players.js' || pathname === '/players.css') {
      const file = path.join(__dirname, pathname.slice(1));
      response.writeHead(200, { 'content-type': pathname.endsWith('.js') ? 'text/javascript; charset=utf-8' : 'text/css; charset=utf-8' });
      response.end(fs.readFileSync(file));
      return;
    }
    response.writeHead(404);
    response.end('Not found');
  });
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  return { server, url: `http://127.0.0.1:${server.address().port}` };
}
const csrfToken = 'c'.repeat(64);
const voteProof = 'b'.repeat(64);
const fakeEmail = 'leonida-plus-qa@example.test';

function jsonResponse(route, status, data, ok = true) {
  return route.fulfill({
    status,
    contentType: 'application/json',
    body: JSON.stringify(ok ? { ok: true, data } : { ok: false, error: data })
  });
}

async function dismissSpoilerPrompt(page) {
  await page.keyboard.press('Escape').catch(() => {});
  await page.evaluate(() => {
    const dismiss = () => {
      document.querySelectorAll('dialog[open]').forEach(dialog => {
        try { dialog.close(); } catch { dialog.remove(); }
      });
      document.querySelectorAll('[role="dialog"],[aria-modal="true"]').forEach(element => element.remove());
    };
    dismiss();
    if (!window.__leonidaPlusTestDialogObserver) {
      const observer = new MutationObserver(dismiss);
      observer.observe(document.documentElement, {
        attributes: true,
        attributeFilter: ['open', 'aria-modal'],
        childList: true,
        subtree: true
      });
      window.__leonidaPlusTestDialogObserver = observer;
    }
  });
  await page.addStyleTag({
    content: 'dialog[open]{display:none!important;pointer-events:none!important}[role="dialog"],[aria-modal="true"]{pointer-events:none!important}'
  }).catch(() => {});
}

async function installApiMocks(page, enabled, calls) {
  await page.route('**/api/v1/**', async route => {
    const request = route.request();
    const url = new URL(request.url());
    const path = url.pathname;
    let body = {};
    try { body = request.postDataJSON() || {}; } catch { /* GET and bodyless requests are expected. */ }
    calls.push({ method: request.method(), path, body });

    if (path === '/api/v1/session' && request.method() === 'GET') {
      return jsonResponse(route, 200, {
        authenticated: true,
        csrfToken,
        user: { id: 'qa-player', email: fakeEmail, emailVerified: true }
      });
    }
    if (path === '/api/v1/leonida-plus/status' && request.method() === 'GET') {
      return jsonResponse(route, 200, {
        enabled,
        votes: { bewaren: 0, inzicht: 0, stijl: 0, streak_freezes: 0, rust: 0 }
      });
    }
    if (path === '/api/v1/leonida-plus/waitlist' && request.method() === 'POST') {
      return jsonResponse(route, 202, {
        confirmed: true,
        voteProof,
        message: 'Je bent aangemeld. Bedankt!'
      });
    }
    if (path === '/api/v1/leonida-plus/votes' && request.method() === 'POST') {
      return jsonResponse(route, 201, { saved: true });
    }
    if (path === '/api/v1/leonida-plus/poll' && request.method() === 'POST') {
      return jsonResponse(route, 201, { saved: true });
    }
    if (path === '/api/v1/leonida-plus/analytics' && request.method() === 'POST') {
      return jsonResponse(route, 202, body.consent === false ? { revoked: true } : { recorded: true });
    }
    if (path === '/api/v1/leonida-plus/admin' && request.method() === 'GET') {
      return jsonResponse(route, 403, { code: 'OWNER_REQUIRED', message: 'Geen eigenaarstoegang.' }, false);
    }
    return jsonResponse(route, 404, { code: 'NOT_FOUND', message: 'Unexpected test API request.' }, false);
  });
}

(async () => {
  const harness = await startLocalHarness();
  const browser = await chromium.launch({ headless: true });
  const errors = [];

  try {
    // The disabled state must never accept research submissions or optional analytics consent.
    {
      const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, locale: 'nl-NL', serviceWorkers: 'block' });
      const page = await context.newPage();
      const calls = [];
      page.on('pageerror', error => errors.push(error.message));
      await installApiMocks(page, false, calls);
      const response = await page.goto(harness.url + '/#/premium', { waitUntil: 'networkidle', timeout: 15000 });
      assert.equal(response?.status(), 200, 'Local Premium test harness must load');
      await page.evaluate(() => { if (typeof window.EXTRA_PAGES?.premium !== 'function') throw new Error('Premium renderer was not registered from players.js'); window.EXTRA_PAGES.premium(); });
      await page.locator('#sb-premium-page').waitFor({ state: 'visible' });
      await page.evaluate(() => { if (typeof window.EXTRA_PAGES?.['sb-elite-how-title'] !== 'function') throw new Error('Legacy Leonida+ how-it-works deep link was not registered'); window.EXTRA_PAGES['sb-elite-how-title'](); });
      await page.locator('#sb-premium-page').waitFor({ state: 'visible' });
      await dismissSpoilerPrompt(page);
      await page.waitForFunction(() => document.querySelector('#sb-plus-confirm-message')?.textContent.toLocaleLowerCase('nl').includes('onderzoeksfuncties'), { timeout: 10000 }).catch(async error => { const debug = await page.evaluate(() => ({ message: document.querySelector('#sb-plus-confirm-message')?.textContent || null, pageTitle: document.title, apiScripts: [...document.scripts].map(script => script.src).filter(Boolean) })); throw new Error('Disabled Leonida+ status did not render: ' + JSON.stringify({ debug, calls }) + ' | ' + error.message); });
      const disabledButtons = await page.locator('#sb-premium-research form button').evaluateAll(buttons => buttons.length > 0 && buttons.every(button => button.disabled));
      assert.equal(disabledButtons, true, 'all research submission buttons must stay disabled while the feature flag is off');
      assert.equal(await page.locator('#sb-plus-analytics-consent').isDisabled(), true, 'optional analytics consent must be disabled while the feature flag is off');
      assert.equal(calls.some(call => call.method === 'POST' && call.path.startsWith('/api/v1/leonida-plus/')), false, 'disabled state must not send research or analytics writes');
      assert.equal(await page.locator('#sb-plus-owner-panel').isVisible().catch(() => false), false, 'owner panel must not be visible to an ordinary account');
      await context.close();
    }

    // Exercise the enabled research experience entirely against mocked API responses.
    {
      const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, locale: 'nl-NL', serviceWorkers: 'block' });
      const page = await context.newPage();
      const calls = [];
      page.on('pageerror', error => errors.push(error.message));
      await installApiMocks(page, true, calls);
      const response = await page.goto(harness.url + '/#/premium', { waitUntil: 'networkidle', timeout: 15000 });
      assert.equal(response?.status(), 200, 'Local Premium test harness must load for enabled-flow checks');
      await page.evaluate(() => { if (typeof window.EXTRA_PAGES?.premium !== 'function') throw new Error('Premium renderer was not registered from players.js'); window.EXTRA_PAGES.premium(); });
      await page.locator('#sb-premium-page').waitFor({ state: 'visible' });
      await dismissSpoilerPrompt(page);
      await page.waitForFunction(() => {
        const button = document.querySelector('#sb-plus-waitlist-form button[type="submit"]');
        return button && !button.disabled;
      });
      assert.equal(await page.locator('#sb-plus-email').inputValue(), fakeEmail, 'verified account email should be prefilled');
      assert.equal(await page.locator('#sb-plus-email').isEditable(), false, 'verified account email should not be editable');

      await page.locator('#sb-plus-waitlist-form input[name="consent"]').check();
      await page.locator('#sb-plus-waitlist-form button[type="submit"]').click();
      await page.getByText('Je bent aangemeld. Bedankt!', { exact: true }).waitFor();
      assert.equal(await page.evaluate(() => sessionStorage.getItem('sb-leonida-plus-vote-proof')), voteProof, 'confirmed account proof should be kept only in session storage');

      const voteOptions = page.locator('#sb-plus-vote-form input[name="vote"]');
      await voteOptions.nth(0).check();
      await voteOptions.nth(1).check();
      await page.locator('#sb-plus-vote-form button[type="submit"]').click();
      await page.getByText('Kies precies drie functies.', { exact: true }).waitFor();
      assert.equal(calls.some(call => call.path === '/api/v1/leonida-plus/votes'), false, 'client must reject fewer than three choices before sending a request');

      await voteOptions.nth(2).check();
      await page.locator('#sb-plus-vote-form button[type="submit"]').click();
      await page.getByText('Bedankt! Je drie stemmen zijn geregistreerd.', { exact: true }).waitFor();
      const voteCall = calls.find(call => call.path === '/api/v1/leonida-plus/votes');
      assert.deepEqual(voteCall?.body.choices, ['bewaren', 'inzicht', 'stijl'], 'vote request must contain exactly the three selected feature keys');
      assert.equal(voteCall?.body.voteProof, voteProof, 'vote request must include the confirmed account proof');

      await page.locator('#sb-plus-poll-form input[name="price"][value="2-4"]').check();
      await page.locator('#sb-plus-poll-form input[name="founders"][value="yes"]').check();
      await page.locator('#sb-plus-poll-form button[type="submit"]').click();
      await page.getByText('Bedankt voor je antwoorden.', { exact: true }).waitFor();
      const pollCall = calls.find(call => call.path === '/api/v1/leonida-plus/poll');
      assert.equal(pollCall?.body.priceBand, '2-4', 'poll request must preserve the selected price band');
      assert.equal(pollCall?.body.foundersInterest, true, 'poll request must preserve the Founders-interest answer');
      assert.equal(pollCall?.body.voteProof, voteProof, 'poll request must include the confirmed account proof');

      await page.locator('#sb-plus-analytics-consent').check();
      await page.waitForFunction(() => sessionStorage.getItem('sb-leonida-plus-analytics') === 'yes');
      assert(calls.some(call => call.path === '/api/v1/leonida-plus/analytics' && call.body.consent === true && call.body.event === 'page_view'), 'analytics event must be sent only after explicit consent');
      await page.locator('#sb-plus-analytics-consent').uncheck();
      await page.waitForFunction(() => sessionStorage.getItem('sb-leonida-plus-analytics') === 'no');
      assert(calls.some(call => call.path === '/api/v1/leonida-plus/analytics' && call.body.consent === false), 'analytics withdrawal must revoke consent');

      assert.equal(await page.locator('#sb-plus-owner-panel').isVisible().catch(() => false), false, 'owner panel must remain hidden without owner authorization');
      assert.equal(calls.some(call => /payment|checkout|subscription/i.test(call.path)), false, 'research flow must not call payment or checkout endpoints');
      await page.setViewportSize({ width: 390, height: 844 });
      const mobile = await page.evaluate(() => ({
        width: document.documentElement.scrollWidth,
        viewport: window.innerWidth,
        minButtonHeight: Math.min(...[...document.querySelectorAll('.sb-premium-page button')].map(button => button.getBoundingClientRect().height))
      }));
      assert(mobile.width <= mobile.viewport, 'Premium page must not overflow horizontally on mobile');
      assert(mobile.minButtonHeight >= 44, 'Premium page buttons must remain touch-friendly on mobile');
      await context.close();
    }

    assert.deepEqual(errors, [], 'Premium research flows must not produce browser errors');
    console.log(JSON.stringify({ passed: true, checks: 20, pageErrors: errors }, null, 2));
  } finally {
    await browser.close();
    await new Promise(resolve => harness.server.close(resolve));
  }
})().catch(error => {
  console.error(error);
  process.exit(1);
});
