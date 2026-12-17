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

async function installApiMocks(page, options, calls) {
  await page.route('**/api/v1/**', async route => {
    const request = route.request();
    const url = new URL(request.url());
    const path = url.pathname;
    let body = {};
    try { body = request.postDataJSON() || {}; } catch { /* GET requests have no JSON body. */ }
    calls.push({ method: request.method(), path, body });

    if (path === '/api/v1/session' && request.method() === 'GET') {
      return jsonResponse(route, 200, {
        authenticated: options.authenticated,
        csrfToken: options.authenticated ? csrfToken : null,
        user: options.authenticated ? { id: 'qa-player', email: 'qa@example.test', emailVerified: true } : null
      });
    }
    if (path === '/api/v1/leonida-plus/stripe/status' && request.method() === 'GET') {
      return jsonResponse(route, 200, {
        available: true,
        authenticated: options.authenticated,
        subscription: options.active ? { status: 'active', cancel_at_period_end: false } : null
      });
    }
    if (path === '/api/v1/leonida-plus/stripe/checkout' && request.method() === 'POST') {
      return jsonResponse(route, 200, { url: 'https://checkout.stripe.com/c/pay/cs_test_example' });
    }
    if (path === '/api/v1/leonida-plus/stripe/portal' && request.method() === 'POST') {
      return jsonResponse(route, 200, { url: 'https://billing.stripe.com/p/session/test' });
    }
    return jsonResponse(route, 404, { code: 'NOT_FOUND', message: 'Unexpected test API request.' }, false);
  });
}

(async () => {
  const browser = await chromium.launch({ headless: true });
  const errors = [];
  try {
    // The price, fairness promise and core route must render without a logged-in player.
    {
      const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, locale: 'nl-NL', serviceWorkers: 'block' });
      const page = await context.newPage();
      const calls = [];
      page.on('pageerror', error => errors.push(error.message));
      await installApiMocks(page, { authenticated: false, active: false }, calls);
      const response = await page.goto(STAGING_URL, { waitUntil: 'networkidle', timeout: 60000 });
      assert.equal(response?.status(), 200);
      await page.locator('#sb-premium-page').waitFor({ state: 'visible' });
      assert.match(await page.locator('body').innerText(), /HOE WORD JE ELITE/i);
      assert.equal(await page.locator('.sb-plus-elite-steps article').count(), 3, 'Elite membership must explain all three activation steps');
      assert.match(await page.locator('#sb-plus-elite-status').innerText(), /Na bevestiging/i);
      assert.match(await page.locator('body').innerText(), /Leonida\+ Elite is je SocialBoost-lidmaatschapsstatus/i);
      assert.match(await page.locator('body').innerText(), /Waarom zou je hiervoor betalen/i);
      assert.match(await page.locator('body').innerText(), /Je betaalt niet om verder te komen/i);
      assert.match(await page.locator('body').innerText(), /Ik heb vanavond maar 45 minuten/i);
      assert.match(await page.locator('body').innerText(), /Vanavond spelen we met de crew/i);
      assert.equal(await page.locator('#sb-plus-why-pay .sb-plus-usecase-grid article').count(), 3,
        'the page must explain the paid value with three concrete gamer situations');
      await page.waitForFunction(() => {
        const button = document.querySelector('#sb-plus-checkout');
        return !!button && !button.hidden && !button.disabled;
      }, { timeout: 10000 }).catch(async () => {
        throw new Error('Leonida+ checkout remained unavailable. API calls: ' + JSON.stringify(calls));
      });
      assert.match(await page.locator('body').innerText(), /€7,99/);
      assert.match(await page.locator('body').innerText(), /inclusief btw/i);
      assert.match(await page.locator('body').innerText(), /Je hoeft nooit te betalen om vooruit te komen/i);
      assert.match(await page.locator('body').innerText(), /Je betaalt voor SocialBoost\. Niet voor GTA-content/i);
      assert.equal(await page.locator('.sb-premium-faq details').count(), 6);
      assert.equal(await page.locator('.sb-plus-compare-grid').count(), 1);
      assert.match(await page.locator('[data-premium-sample="report"]').innerText(), /INTERACTIEF VOORBEELD/);
      assert.equal(await page.locator('[data-premium-sample="report"] .sb-plus-demo-bars p').count(), 5,
        'the public report preview must show five transparent sample categories');
      assert.match(await page.locator('[data-premium-sample="report"]').innerText(), /42/);
      assert.match(await page.locator('[data-premium-sample="report"]').innerText(), /191/);
      const plannerDemo = page.locator('[data-premium-sample="planner"]');
      await plannerDemo.locator('[data-demo-mode="story"]').click();
      await plannerDemo.locator('[data-demo-panel="story"] [data-demo-task]').first().check();
      assert.match(await plannerDemo.locator('#sb-plus-demo-progress').innerText(), /1 van 4/);
      await plannerDemo.locator('[data-demo-mode="online"]').click();
      await plannerDemo.locator('[data-demo-panel="online"] [data-demo-task]').first().check();
      assert.match(await plannerDemo.locator('#sb-plus-demo-progress').innerText(), /1 van 4/);
      await page.locator('#sb-plus-checkout').click();
      assert.equal(await page.locator('#sb-plus-checkout-step').isVisible(), true);
      assert.equal(await page.locator('#sb-plus-checkout-account-link').isVisible(), true);
      assert.equal(calls.some(call => call.method === 'POST' && call.path.endsWith('/checkout')), false,
        'guest users must authenticate before a checkout session is created');
      await context.close();
    }

    // An authenticated player can request a Stripe-hosted checkout; the browser never grants access itself.
    {
      const context = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'nl-NL', serviceWorkers: 'block' });
      const page = await context.newPage();
      const calls = [];
      page.on('pageerror', error => errors.push(error.message));
      await installApiMocks(page, { authenticated: true, active: false }, calls);
      await page.route('https://checkout.stripe.com/**', route => route.fulfill({ status: 200, contentType: 'text/html', body: '<title>Stripe test checkout</title>' }));
      const response = await page.goto(STAGING_URL, { waitUntil: 'networkidle', timeout: 60000 });
      assert.equal(response?.status(), 200);
      await page.locator('#sb-premium-page').waitFor({ state: 'visible' });
      await page.locator('#sb-plus-checkout').waitFor({ state: 'visible', timeout: 10000 });
      await page.locator('#sb-plus-checkout').click();
      await page.locator('#sb-plus-checkout-continue').click();
      await page.waitForURL(/checkout\.stripe\.com/);
      const checkout = calls.find(call => call.method === 'POST' && call.path.endsWith('/checkout'));
      assert(checkout, 'authenticated player must request the server-created Stripe Checkout URL');
      assert.equal(checkout.body?.amount, undefined, 'the browser must not choose the subscription amount');
      const mobile = await page.evaluate(() => ({
        viewport: innerWidth,
        width: document.documentElement.scrollWidth,
        buttonHeight: document.querySelector('#sb-plus-checkout-bottom')?.getBoundingClientRect().height || 0
      }));
      assert(mobile.width <= mobile.viewport, 'mobile layout must not overflow horizontally');
      assert(mobile.buttonHeight >= 44, 'mobile checkout target must remain touch friendly');
      await context.close();
    }

    // A success/cancel URL is informational only: server subscription status remains the source of truth.
    {
      const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, locale: 'nl-NL', serviceWorkers: 'block' });
      const page = await context.newPage();
      const calls = [];
      await installApiMocks(page, { authenticated: true, active: false }, calls);
      await page.goto('https://player-test.socialboost.nl/?success=1#/premium?session_id=cs_test_not_verified', { waitUntil: 'networkidle', timeout: 60000 });
      await page.locator('#sb-premium-page').waitFor({ state: 'visible' });
      await page.locator('#sb-plus-return-message').waitFor({ state: 'visible' });
      assert.match(await page.locator('#sb-plus-return-message').innerText(), /wachten nog op de bevestiging van Stripe/i);
      assert.equal(await page.locator('#sb-plus-portal').isVisible(), false,
        'a success query must not activate a subscription or expose the billing portal');
      assert.equal(calls.some(call => call.path.endsWith('/checkout') && call.method === 'POST'), false);
      await context.close();
    }

    // A subscription reported active by the server exposes the portal, not another checkout.
    {
      const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, locale: 'nl-NL' });
      const page = await context.newPage();
      const calls = [];
      await installApiMocks(page, { authenticated: true, active: true }, calls);
      await page.goto(STAGING_URL, { waitUntil: 'networkidle', timeout: 60000 });
      await page.locator('#sb-premium-page').waitFor({ state: 'visible' });
      assert.equal(await page.locator('#sb-plus-portal').isVisible(), true);
      assert.equal(await page.locator('#sb-plus-checkout').isVisible(), false);
      await page.locator('#sb-plus-elite-badge').waitFor({ state: 'visible' });
      assert.match(await page.locator('#sb-plus-elite-status').innerText(), /Je bent Leonida\+ Elite/i);
      await page.locator('#sb-plus-session-goal').fill('Crew-avond voorbereiden');
      await page.locator('#sb-plus-session-note').fill('Vrijdag 20:00 bij de garage');
      await page.locator('#sb-plus-session-add').click();
      assert.match(await page.locator('#sb-plus-online-content').innerText(), /Crew-avond voorbereiden/);
      assert.match(await page.locator('#sb-plus-online-content').innerText(), /Vrijdag 20:00 bij de garage/);
      assert.match(await page.locator('#sb-plus-online-content').innerText(), /doel in je overzicht/);
      const downloadPromise = page.waitForEvent('download');
      await page.locator('#sb-plus-session-export').click();
      const download = await downloadPromise;
      assert.equal(download.suggestedFilename(), 'mijn-leonida-plus-sessies.csv');
      await context.close();
    }

    assert.deepEqual(errors, [], 'Leonida+ must not produce browser errors');
    console.log('Leonida+ tests passed: conversion page, price, free progression, guest gate, Stripe checkout, return validation, active subscription and mobile layout.');
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exit(1); });
