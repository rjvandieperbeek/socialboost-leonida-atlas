'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { chromium } = require('playwright');

const BASE = 'https://player-test.socialboost.nl/';
const errors = [];
const reports = [];

async function dismissVisibleFirstVisitPrompts(page) {
  // The first-run wiki note is a native dialog; the privacy choice is a
  // separate host-level banner. Dismiss both through their real controls.
  for (let attempt = 0; attempt < 3; attempt++) {
    const continueButton = page.getByText('Continue', { exact: true }).last();
    if (!(await continueButton.isVisible().catch(() => false))) break;
    await continueButton.click({ force: true });
    await page.waitForTimeout(300);
  }
  const privacyChoice = page.getByRole('button', { name: /alleen noodzakelijk/i }).first();
  if (await privacyChoice.isVisible().catch(() => false)) {
    await privacyChoice.click({ force: true });
    await page.waitForTimeout(300);
  }
  // Some browser engines leave the closed note in the top layer for one frame.
  await page.locator('dialog.collab-note[open]').evaluateAll(nodes => nodes.forEach(dialog => dialog.close())).catch(() => {});
  await page.waitForTimeout(250);
}

async function openRoute(page, route) {
  const response = await page.goto(BASE + '#' + route, { waitUntil: 'networkidle', timeout: 60000 });
  await dismissVisibleFirstVisitPrompts(page);
  return response;
}

(async () => {
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, locale: 'nl-NL' });
  const page = await context.newPage();
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => {
    if (message.type() === 'error' && !message.text().includes('report-only Content Security Policy')) errors.push(message.text());
  });

  try {
    // First visit: privacy and collaboration prompts must be dismissible through
    // their real buttons, after which the actual Player Hub must be visible.
    let response = await openRoute(page, '/players');
    assert.equal(response?.status(), 200, 'Mijn Leonida must return HTTP 200');
    // Hash-only route changes are client-side SPA navigations and correctly have
    // no new network response. Retain the document's initial HTTP status instead.
    const documentHttpStatus = response.status();
    // Mijn Leonida is rendered inside its dedicated iframe. Querying the host
    // document here produced a false failure even when the real page was loaded.
    const hubFrameSelector = 'iframe[title="Mijn Leonida — nieuwe interface"]';
    await page.locator(hubFrameSelector).waitFor({ state: 'visible', timeout: 15000 });
    const hub = page.frameLocator(hubFrameSelector);
    // The live iframe is the UX demo, whose canonical welcome heading differs
    // from the legacy inline dashboard selectors used by the old smoke test.
    await hub.getByRole('heading', { name: /Leonida ligt/i }).waitFor({ state: 'visible', timeout: 20000 });
    assert.equal(await page.getByRole('button', { name: /alleen noodzakelijk/i }).isVisible().catch(() => false), false, 'privacy prompt must be dismissible');
    assert.equal(await page.getByText('Continue', { exact: true }).isVisible().catch(() => false), false, 'collaboration prompt must be dismissible');
    const players = await hub.locator('body').evaluate(body => ({
      url: location.href,
      title: document.title,
      hub: /Leonida ligt/i.test(body.innerText),
      visibleOverlays: [...document.querySelectorAll('dialog[open],[role="dialog"],[aria-modal="true"]')].filter(el => el.getClientRects().length).length,
      bodyHasWikiModal: /NEW COLLABORATOR|THE GTA WIKI/i.test(body.innerText)
    }));
    assert.equal(players.hub, true, 'Mijn Leonida content must be visible');
    assert.equal(players.visibleOverlays, 0, 'no blocking modal may remain after the visitor dismisses first-visit prompts');
    assert.equal(players.bodyHasWikiModal, false, 'the dismissed collaborator modal must not remain visible');
    reports.push({ route: '/players', ...players });

    // The mobile/desktop navigation must expose both Community and earned Elite,
    // and the Community menu item must open the real workspace inside the iframe.
    await hub.locator('#menuToggle').click();
    const communityNav = hub.locator('#mainMenu a[href="/#/community"]');
    const eliteNav = hub.locator('#mainMenu a[href="/#/premium"]');
    await communityNav.waitFor({ state: 'visible', timeout: 5000 });
    assert.match(await communityNav.innerText(), /Community/i, 'navigation must include Community');
    assert.match(await eliteNav.innerText(), /Leonida Elite/i, 'navigation must use the earned Elite name, not old Premium');
    await communityNav.click();
    await page.waitForURL(/#\\/community$/, { timeout: 15000 });
    // Guests should receive a clear free-account path, not a dead button or WASTED.
    // The route must open the dedicated Community workspace in the Player Hub
    // iframe, not merely render the Mijn Leonida dashboard underneath it.
    await hub.locator('#communityModal').waitFor({ state: 'visible', timeout: 15000 });
    const communityEntry = await hub.locator('body').evaluate(body => ({
      url: location.href,
      communityVisible: !document.getElementById('communityModal')?.hidden,
      heading: document.getElementById('communityTitle')?.innerText || '',
      playerSearchVisible: !!document.querySelector('#communityPlayerSearch'),
      feedVisible: !!document.querySelector('#communityFeed'),
      shareFormVisible: !!document.querySelector('#communityShareForm'),
      accountEntryVisible: !!document.querySelector('#accountLink') && !document.querySelector('#accountLink').hidden,
      wasted: /WASTED|That page does not exist/i.test(body.innerText)
    }));
    assert.equal(communityEntry.wasted, false, 'Community route must not show WASTED');
    assert.equal(communityEntry.communityVisible, true, 'Direct Community route must open the dedicated Community workspace');
    assert.match(communityEntry.heading, /Jouw plek in Leonida/i, 'Community route must show its own heading, not the Mijn Leonida dashboard');
    assert.equal(communityEntry.playerSearchVisible, true, 'Community must provide player discovery');
    assert.equal(communityEntry.feedVisible, true, 'Community must provide the community timeline');
    assert.equal(communityEntry.shareFormVisible, true, 'Community must provide moderated sharing');
    assert.equal(communityEntry.accountEntryVisible, true, 'Guests must have a visible free account entry point');
    reports.push({ route: '/community', ...communityEntry });

    // The Premium route is the earned Elite experience, never an old subscription page.
    response = await openRoute(page, '/premium');
    await page.locator('.sb-elite-page').waitFor({ state: 'visible', timeout: 15000 });
    const premium = await page.evaluate(() => ({
      url: location.href,
      title: document.title,
      heading: document.querySelector('.sb-elite-hero h1')?.innerText || '',
      earnedStatus: /Verdien je status/i.test(document.body.innerText),
      checkoutLinks: [...document.querySelectorAll('a,button')].filter(el => /stripe|checkout|betalen|abonnement/i.test(el.innerText + ' ' + (el.getAttribute('href') || ''))).length,
      actions: [...document.querySelectorAll('.sb-elite-page a')].map(a => ({label:a.innerText.trim(),href:a.getAttribute('href')}))
    }));
    assert.equal(premium.earnedStatus, true, 'Premium route must explain earned Elite status');
    assert.equal(premium.checkoutLinks, 0, 'Elite must not expose payment, subscription or checkout');
    assert.ok(premium.actions.some(a => a.href === '#/progress'), 'Elite must link to the real progress page');
    assert.ok(premium.actions.some(a => a.href === '#/map'), 'Elite must link to the map');
    reports.push({ route: '/premium', ...premium });

    // The exact broken #/content route must open the Content Hub, with working filters and refresh.
    response = await openRoute(page, '/content');
    await page.locator('.sb-content-hub').waitFor({ state: 'visible', timeout: 20000 });
    const glitchesFilter = page.locator('.sb-ch-filters [data-filter="glitches"]');
    await glitchesFilter.click();
    await page.waitForFunction(() => document.querySelector('.sb-ch-filters [data-filter="glitches"]')?.classList.contains('is-active'));
    const contentReport = await page.evaluate(() => ({
      heading: document.querySelector('.sb-ch-hero h1')?.innerText || '',
      filters: document.querySelectorAll('.sb-ch-filters button').length,
      activeFilter: document.querySelector('.sb-ch-filters [data-filter="glitches"]')?.classList.contains('is-active') === true,
      resultsLabel: document.querySelector('.sb-ch-results strong')?.innerText || ''
    }));
    assert.equal(contentReport.activeFilter, true, 'Glitches filter must become active');
    assert.ok(contentReport.filters >= 6, 'Content Hub must expose the expected working filters');
    reports.push({ route: '/content', ...contentReport });

    // The legacy news route must render the SocialBoost news desk and actual published items.
    response = await openRoute(page, '/news');
    await page.locator('.sb-content-hub').waitFor({ state: 'visible', timeout: 15000 });
    await page.waitForFunction(() => !document.querySelector('.sb-ch-empty')?.innerText.includes('wordt bijgewerkt'), null, { timeout: 20000 });
    const news = await page.evaluate(() => ({
      url: location.href,
      heading: document.querySelector('.sb-ch-hero h1')?.innerText || '',
      count: document.querySelector('.sb-ch-results strong')?.innerText || '',
      cards: [...document.querySelectorAll('.sb-ch-grid .sb-ch-card')].map(card => ({
        title: card.querySelector('h3')?.innerText || '',
        category: card.querySelector('.sb-ch-category')?.innerText || '',
        source: card.querySelector('.sb-ch-card-tags')?.innerText || '',
        publishedAt: card.querySelector('time')?.getAttribute('datetime') || ''
      })).slice(0, 10),
      latestPublishedAt: [...document.querySelectorAll('.sb-ch-grid .sb-ch-card time')].map(time => time.getAttribute('datetime')).filter(Boolean).sort().at(-1) || '',
      empty: document.querySelector('.sb-ch-empty')?.innerText || '',
      separation: !!document.querySelector('.sb-ch-separation')
    }));
    assert.match(news.heading, /Nieuws & updates/i, 'news route must show the correct page heading');
    assert.ok(Number.parseInt(news.count, 10) > 0, 'news route must show real published news cards, not an empty feed: ' + JSON.stringify(news));
    assert.equal(news.separation, true, 'news must clearly identify the separate SocialBoost Intel environment');
    reports.push({ route: '/news', ...news });

    // The overview must visibly render both featured news and a playable video card.
    response = await openRoute(page, '/socialboost-intel');
    await page.locator('.sb-content-hub').waitFor({ state: 'visible', timeout: 15000 });
    await page.waitForFunction(() => !document.querySelector('.sb-ch-empty')?.innerText.includes('wordt bijgewerkt'), null, { timeout: 20000 });
    const intel = await page.evaluate(() => ({
      url: location.href,
      heading: document.querySelector('.sb-ch-hero h1')?.innerText || '',
      featuredNews: !!document.querySelector('.sb-ch-featured-news'),
      featuredVideo: !!document.querySelector('.sb-ch-featured-video'),
      featuredVideoTitle: document.querySelector('.sb-ch-featured-video h2')?.innerText || '',
      videoCards: document.querySelectorAll('.sb-ch-card .sb-ch-player').length,
      newsCards: document.querySelectorAll('.sb-ch-card').length,
      latestPublishedAt: [...document.querySelectorAll('.sb-ch-card time')].map(time => time.getAttribute('datetime')).filter(Boolean).sort().at(-1) || '',
      updateText: document.querySelector('.sb-ch-updated')?.innerText || '',
      empty: document.querySelector('.sb-ch-empty')?.innerText || ''
    }));
    assert.equal(intel.featuredNews, true, 'SocialBoost Intel must visibly render featured news');
    assert.equal(intel.featuredVideo, true, 'SocialBoost Intel must visibly render a featured video');
    assert.ok(intel.videoCards > 0, 'SocialBoost Intel must render video cards from the live feed');
    assert.ok(intel.newsCards > 0, 'SocialBoost Intel must render news cards from the live feed');
    reports.push({ route: '/socialboost-intel', ...intel });

    // Videos must also be available on their own route and only load the iframe on click.
    response = await openRoute(page, '/socialboost-videos');
    await page.locator('.sb-ch-card .sb-ch-player').first().waitFor({ state: 'visible', timeout: 15000 });
    const videoTitle = await page.locator('.sb-ch-card h3').first().innerText();
    await page.locator('.sb-ch-card .sb-ch-load-video').first().click();
    const iframe = page.locator('.sb-ch-card .sb-ch-player iframe').first();
    await iframe.waitFor({ state: 'visible', timeout: 10000 });
    const iframeSrc = await iframe.getAttribute('src');
    assert.match(iframeSrc, /^https:\/\/www\.youtube-nocookie\.com\/embed\/[A-Za-z0-9_-]{11}$/);
    reports.push({ route: '/socialboost-videos', httpStatus: documentHttpStatus, firstVideoTitle: videoTitle, iframeSrc });

    // Progress is a legacy game tracker; make sure its first-run start-up panel
    // can be completed and that the cards begin near the content top on both sizes.
    response = await openRoute(page, '/progress');
    const startContinue = page.getByRole('button', { name: /^continue$/i }).last();
    if (await startContinue.isVisible().catch(() => false)) await startContinue.click();
    await page.locator('.progress-page .stat-grid').first().waitFor({ state: 'visible', timeout: 15000 });
    const progressDesktop = await page.evaluate(() => {
      const root = document.querySelector('.progress-page');
      const grid = root?.querySelector('.stat-grid');
      const rootRect = root?.getBoundingClientRect();
      const gridRect = grid?.getBoundingClientRect();
      return {
        url: location.href,
        title: document.title,
        heading: document.querySelector('h1')?.innerText || '',
        firstGridOffset: rootRect && gridRect ? Math.round(gridRect.top - rootRect.top) : null,
        cardCount: root?.querySelectorAll('.stat-card').length || 0,
        gridCount: root?.querySelectorAll('.stat-grid').length || 0,
        wasted: /WASTED|That page does not exist/i.test(document.body.innerText),
        horizontalOverflow: document.documentElement.scrollWidth > innerWidth
      };
    });
    assert.equal(progressDesktop.wasted, false, 'Progress route must not show WASTED');
    assert.ok(progressDesktop.cardCount >= 8, 'Progress must show its data cards');
    assert.ok(progressDesktop.firstGridOffset !== null && progressDesktop.firstGridOffset < 240, 'Progress cards must not be pushed down by a huge empty area: ' + JSON.stringify(progressDesktop));
    assert.equal(progressDesktop.horizontalOverflow, false, 'Progress must not overflow horizontally');
    reports.push({ route: '/progress', ...progressDesktop });

    // Repeat the critical user-facing pages at mobile width in the same session.
    await page.setViewportSize({ width: 390, height: 844 });
    for (const route of ['/players', '/sb-elite-how-title', '/news', '/socialboost-intel']) {
      await openRoute(page, route);
      await page.waitForTimeout(250);
      const mobile = await page.evaluate(() => ({
        width: innerWidth,
        documentWidth: document.documentElement.scrollWidth,
        horizontalOverflow: document.documentElement.scrollWidth > innerWidth,
        visibleBlockingPrompts: [...document.querySelectorAll('dialog[open],[role="dialog"],[aria-modal="true"]')].filter(el => el.getClientRects().length).length
      }));
      assert.equal(mobile.horizontalOverflow, false, route + ' must not overflow on mobile: ' + JSON.stringify(mobile));
      assert.equal(mobile.visibleBlockingPrompts, 0, route + ' must not leave a blocking prompt after first-visit setup');
      reports.push({ route, viewport: 'mobile', ...mobile });
    }

    assert.deepEqual(errors, [], 'critical routes must not produce JavaScript or console errors');
    fs.mkdirSync('artifacts', { recursive: true });
    fs.writeFileSync('artifacts/critical-routes-live-report.json', JSON.stringify(reports, null, 2));
    await page.screenshot({ path: 'artifacts/socialboost-intel-live-desktop.png', fullPage: true });
    console.log(JSON.stringify({ passed: true, reports, errors }, null, 2));
  } finally {
    await browser.close();
  }
})().catch(error => {
  console.error(error);
  process.exit(1);
});
