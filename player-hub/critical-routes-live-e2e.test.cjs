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
  await page.waitForTimeout(250);
}

async function openRoute(page, route) {
  const response = await page.goto(BASE + '#' + route, { waitUntil: 'domcontentloaded', timeout: 60000 });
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
    let response;
    // The internal Player Hub fallback used by account flows must also show
    // earned Elite, never the retired paid Premium card.
    response = await openRoute(page, '/players?account=1');
    const documentHttpStatus = response?.status() ?? null;
    assert.equal(documentHttpStatus, 200, 'Player Hub document must return HTTP 200');
    await page.locator('.sb-ph-elite').waitFor({ state: 'attached', timeout: 15000 });
    const internalPlayerHub = await page.locator('.sb-ph-elite').evaluate(card => ({
      title: card.querySelector('h3')?.textContent || '',
      text: card.textContent || '',
      link: card.querySelector('a')?.getAttribute('href') || ''
    }));
    assert.match(internalPlayerHub.title, /Verdien je status met XP/i);
    assert.equal(internalPlayerHub.link, '#/premium');
    assert.doesNotMatch(internalPlayerHub.text, /SocialBoost Premium|Premium-abonnement|Stripe|checkout|advertentievrij/i);
    reports.push({ route: '/players?account=1', eliteCard: internalPlayerHub });

    // First visit: privacy and collaboration prompts must be dismissible through
    // their real buttons, after which the actual Player Hub must be visible.
    response = await openRoute(page, '/players');
    // Hash-only route changes are client-side SPA navigations and correctly have
    // no new network response. The initial document response was checked above.
    // Mijn Leonida is rendered inside its dedicated iframe. Querying the host
    // document here produced a false failure even when the real page was loaded.
    const hubFrameSelector = 'iframe[title="Mijn Leonida — nieuwe interface"]';
    await page.locator(hubFrameSelector).waitFor({ state: 'visible', timeout: 15000 });
    const hub = page.frameLocator(hubFrameSelector);
    // The live iframe is the UX demo, whose canonical welcome heading differs
    // from the legacy inline dashboard selectors used by the old smoke test.
    await hub.getByRole('heading', { name: /Leonida ligt/i }).waitFor({ state: 'visible', timeout: 20000 });
    const uxFrame = page.frames().find(frame => frame.url().includes('/ux-demo.html'));
    assert.ok(uxFrame, 'Mijn Leonida UX iframe must be attached');
    await uxFrame.waitForFunction(() => window.__sbUXDemoReady === true, null, { timeout: 10000 });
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
    const menuButton = hub.locator('#menuToggle');
    if (await menuButton.getAttribute('aria-expanded') !== 'true') await menuButton.click();
    await hub.locator('#menuToggle[aria-expanded="true"]').waitFor({ state: 'visible', timeout: 5000 });
    await hub.locator('#mainMenu:not([hidden])').waitFor({ state: 'visible', timeout: 5000 });
    const communityNav = hub.locator('#mainMenu a[href="/#/community"]');
    const eliteNav = hub.locator('#mainMenu a[href="/#/premium"]');
    const glitchesNav = hub.locator('#mainMenu a[href="/#/glitches"]');
    const contentHubNav = hub.locator('#mainMenu a[href="/#/content"]');
    await communityNav.waitFor({ state: 'visible', timeout: 5000 });
    await eliteNav.waitFor({ state: 'visible', timeout: 5000 });
    await glitchesNav.waitFor({ state: 'visible', timeout: 5000 });
    await contentHubNav.waitFor({ state: 'visible', timeout: 5000 });
    assert.match(await communityNav.innerText(), /Community/i, 'navigation must include Community');
    assert.match(await eliteNav.innerText(), /Leonida Elite/i, 'navigation must use the earned Elite name, not old Premium');
    assert.match(await glitchesNav.innerText(), /Glitches & Updates/i, 'navigation must include the separate GTA VI feed');
    assert.match(await contentHubNav.innerText(), /SocialBoost Intel/i, 'Content Hub must be clearly labelled as SocialBoost Intel');
    assert.equal(await hub.locator('#mainMenu a[href="/#/premium"]').count(), 1, 'the old hash must resolve to the new earned Elite dashboard');
    await communityNav.click();
    await page.waitForURL(/#\/community$/, { timeout: 15000 });
    // Guests should receive a clear free-account path, not a dead button or WASTED.
    // The route must open the dedicated Community workspace in the Player Hub
    // iframe, not merely render the Mijn Leonida dashboard underneath it.
    await hub.locator('#communityModal').waitFor({ state: 'visible', timeout: 15000 });
    // Community checks the account session asynchronously after opening its modal.
    await hub.locator('#communityGuestGate').waitFor({ state: 'visible', timeout: 10000 });
    const communityEntry = await hub.locator('body').evaluate(body => ({
      url: location.href,
      communityVisible: !document.getElementById('communityModal')?.hidden,
      heading: document.getElementById('communityTitle')?.innerText || '',
      guestGateVisible: !!document.getElementById('communityGuestGate') && !document.getElementById('communityGuestGate').hidden,
      workspaceVisible: !!document.getElementById('communityWorkspace') && !document.getElementById('communityWorkspace').hidden,
      accountEntryVisible: !!document.querySelector('#accountLink') && !document.querySelector('#accountLink').hidden,
      wasted: /WASTED|That page does not exist/i.test(body.innerText)
    }));
    assert.equal(communityEntry.wasted, false, 'Community route must not show WASTED');
    assert.equal(communityEntry.communityVisible, true, 'Direct Community route must open its own entry screen');
    assert.match(communityEntry.heading, /Jouw plek in Leonida/i, 'Community route must show its own heading');
    assert.equal(communityEntry.guestGateVisible, true, 'Guests must see the free-account gate');
    assert.equal(communityEntry.workspaceVisible, false, 'Community actions must stay account-only');
    assert.equal(communityEntry.accountEntryVisible, true, 'Guests must have a visible free account entry point');
    await hub.locator('#communityGuestLogin').click();
    await hub.locator('#accountModal').waitFor({ state: 'visible', timeout: 5000 });
    await hub.locator('#accountClose').click();
    reports.push({ route: '/community', ...communityEntry, guestAccountFlow: 'opened and closed with real controls' });

    // Premium is the explanation + live progress path; Elite is the actual gold player dashboard.
    response = await openRoute(page, '/premium');
    const premiumIframe = page.locator('iframe[title="Mijn Leonida — nieuwe interface"]');
    await premiumIframe.waitFor({ state: 'visible', timeout: 15000 });
    await page.waitForFunction(() => {
      const frame = document.querySelector('iframe[title="Mijn Leonida — nieuwe interface"]');
      return !!frame && frame.src.includes('view=premium') && frame.contentWindow.location.href.includes('view=premium');
    }, null, { timeout: 15000 });
    const premiumFrame = page.frames().find(frame => frame.url().includes('/ux-demo.html') && frame.url().includes('view=premium'));
    assert.ok(premiumFrame, 'Premium must open its explanation and progression view');
    await premiumFrame.waitForFunction(() => window.__sbUXDemoReady === true, null, { timeout: 10000 });
    await premiumFrame.locator('#elite-info:not(.hidden)').waitFor({ state: 'visible', timeout: 15000 });
    const premium = await premiumFrame.evaluate(() => ({
      heading: document.querySelector('#elite-info h1')?.innerText || '',
      copy: document.querySelector('#elite-info .elite-info-hero > p')?.innerText || '',
      progress: !!document.getElementById('eliteInfoBarFill'),
      xpActions: [...document.querySelectorAll('.elite-info-xp strong')].map(x => x.innerText),
      steps: document.querySelectorAll('.elite-info-step').length,
      rewards: document.querySelectorAll('.elite-info-reward').length,
      dashboardLink: document.getElementById('eliteInfoDashboard')?.getAttribute('href') || '',
      checkout: [...document.querySelectorAll('#elite-info a,#elite-info button')].filter(el => /stripe|checkout|betalen|abonnement/i.test(el.innerText + ' ' + (el.getAttribute('href') || ''))).length
    }));
    assert.match(premium.heading, /Word Leonida Elite/i);
    assert.match(premium.copy, /Level 30/i);
    assert.equal(premium.progress, true, 'Premium must show live progression toward Elite');
    assert.deepEqual(premium.xpActions, ['+10','+5','+5','+20','+10','+5']);
    assert.equal(premium.steps, 4, 'the route to Elite must be explained in four clear steps');
    assert.equal(premium.rewards, 15, 'all 15 free rewards must be explained');
    assert.equal(premium.dashboardLink, '/#/elite', 'the explainer must link to the gold dashboard');
    assert.equal(premium.checkout, 0, 'Premium must not expose payment or subscription');
    reports.push({ route: '/premium', ...premium });

    response = await openRoute(page, '/elite');
    await page.waitForFunction(() => {
      const frame = document.querySelector('iframe[title="Mijn Leonida — nieuwe interface"]');
      return !!frame && frame.src.includes('view=elite') && frame.contentWindow.location.href.includes('view=elite');
    }, null, { timeout: 15000 });
    const goldFrame = page.frames().find(frame => frame.url().includes('/ux-demo.html') && frame.url().includes('view=elite'));
    assert.ok(goldFrame, 'Elite must open its own gold dashboard');
    await goldFrame.locator('#dash:not(.hidden)').waitFor({ state: 'visible', timeout: 15000 });
    const goldDashboard = await goldFrame.evaluate(() => ({
      goldTheme: document.body.dataset.eliteDashboard === 'true',
      progression: document.querySelector('.dashboard-progression')?.innerText || '',
      rewards: document.querySelectorAll('#eliteRewardGrid .elite-reward-card').length
    }));
    assert.equal(goldDashboard.goldTheme, true);
    assert.match(goldDashboard.progression, /Totale XP/);
    assert.equal(goldDashboard.rewards, 15);
    reports.push({ route: '/elite', ...goldDashboard });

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

    // Progress must open the real Jason, Lucia and Shared workspace inside
    // the same UX iframe used by Mijn Leonida, not a stale legacy stat-grid page.
    response = await openRoute(page, '/progress');
    const progressFrameSelector = 'iframe[title="Mijn Leonida — nieuwe interface"]';
    await page.locator(progressFrameSelector).waitFor({ state: 'visible', timeout: 15000 });
    const progressHub = page.frameLocator(progressFrameSelector);
    await progressHub.locator('#characterPanel').waitFor({ state: 'visible', timeout: 20000 });
    const progressDesktop = await progressHub.locator('#characterPanel').evaluate(panel => ({
      url: location.href,
      heading: panel.querySelector('h2')?.innerText || '',
      characters: [...panel.querySelectorAll('.character-tab')].map(tab => tab.dataset.character),
      selectedCharacter: panel.querySelector('.character-tab[aria-pressed="true"]')?.dataset.character || null,
      horizontalOverflow: document.documentElement.scrollWidth > innerWidth
    }));
    assert.match(progressDesktop.heading, /Voortgang per personage/i);
    assert.deepEqual(progressDesktop.characters, ['jason','lucia','shared']);
    assert.equal(progressDesktop.selectedCharacter, 'jason');
    assert.equal(progressDesktop.horizontalOverflow, false);
    reports.push({ route: '/progress', ...progressDesktop });

    // GTA VI homepage/Glitches feed is a separate dataset from SocialBoost Intel.
    response = await openRoute(page, '/glitches');
    await page.getByRole('heading', { name: /Glitches & Updates/i }).waitFor({ state: 'visible', timeout: 20000 });
    const gtaFeed = await page.locator('.sb-auto-page').evaluate(root => ({
      title: root.querySelector('h1')?.innerText || '',
      cards: root.querySelectorAll('.sb-auto-card').length,
      filters: [...root.querySelectorAll('.sb-auto-filters a')].map(link => link.innerText.trim()),
      videoButtons: root.querySelectorAll('.sb-auto-load-video').length,
      iframesBeforeClick: root.querySelectorAll('iframe').length,
      separationNote: root.querySelector('.sb-auto-disclaimer')?.innerText || ''
    }));
    assert.match(gtaFeed.title, /Glitches & Updates/i);
    assert.ok(gtaFeed.cards > 0, 'GTA VI feed must render real items from data/auto_news.json and data/auto_clips.json');
    assert.ok(gtaFeed.filters.includes('Zeldzame voertuigen') && gtaFeed.filters.includes('Zeldzame items') && gtaFeed.filters.includes('GTA VI Nieuws'));
    assert.ok(gtaFeed.videoButtons > 0, 'GTA VI feed must expose video load controls');
    assert.equal(gtaFeed.iframesBeforeClick, 0, 'third-party video iframe must not load before user click');
    assert.match(gtaFeed.separationNote, /los van de SocialBoost Intel Content Hub/i);
    await page.locator('.sb-auto-load-video').first().click();
    const gtaIframe = page.locator('.sb-auto-player iframe').first();
    await gtaIframe.waitFor({ state: 'visible', timeout: 10000 });
    const gtaIframeSrc = await gtaIframe.getAttribute('src');
    assert.match(gtaIframeSrc, /^https:\/\/www\.youtube-nocookie\.com\/embed\/[A-Za-z0-9_-]{11}$/);
    await page.locator('.sb-auto-filters a').filter({ hasText: 'GTA Online' }).click();
    await page.locator('.sb-auto-notice').waitFor({ state: 'visible', timeout: 10000 });
    assert.equal(await page.locator('.sb-auto-card').count(), 0, 'GTA Online must not show GTA V or unverified GTA VI methods');
    reports.push({ route: '/glitches', ...gtaFeed, iframeSrc: gtaIframeSrc, gtaOnlineFilter: 'empty with release-status notice' });

    // The homepage preview must mount the same separate feed after the native What's New strip.
    await openRoute(page, '/');
    await page.locator('#sb-auto-content-home').waitFor({ state: 'visible', timeout: 20000 });
    const homeFeed = await page.locator('#sb-auto-content-home').evaluate(root => ({
      heading: root.querySelector('h2')?.innerText || '',
      items: root.querySelectorAll('.sb-auto-home-items a').length,
      text: root.innerText
    }));
    assert.match(homeFeed.heading, /Glitches, Cheats & Updates/i);
    assert.ok(homeFeed.items > 0, 'homepage preview must show items from the separate GTA VI feeds');
    assert.match(homeFeed.text, /los van SocialBoost Intel/i);
    reports.push({ route: '/', homeFeed });

    // Verify the mobile menu itself, not just page width. The same canonical
    // Community and Elite destinations must be visible and clickable on phones.
    await page.setViewportSize({ width: 390, height: 844 });
    await openRoute(page, '/players');
    const mobileHub = page.frameLocator(progressFrameSelector);
    await mobileHub.locator('#menuToggle').click();
    const mobileCommunityNav = mobileHub.locator('#mainMenu a[href="/#/community"]');
    const mobileEliteNav = mobileHub.locator('#mainMenu a[href="/#/premium"]');
    const mobileGlitchesNav = mobileHub.locator('#mainMenu a[href="/#/glitches"]');
    await mobileCommunityNav.waitFor({ state: 'visible', timeout: 5000 });
    await mobileEliteNav.waitFor({ state: 'visible', timeout: 5000 });
    await mobileGlitchesNav.waitFor({ state: 'visible', timeout: 5000 });
    assert.match(await mobileCommunityNav.innerText(), /Community/i);
    assert.match(await mobileEliteNav.innerText(), /Leonida Elite/i);
    assert.match(await mobileGlitchesNav.innerText(), /Glitches & Updates/i);
    await mobileCommunityNav.click();
    await page.waitForURL(/#\/community$/, { timeout: 15000 });
    await mobileHub.locator('#communityGuestGate').waitFor({ state: 'visible', timeout: 15000 });
    reports.push({ route: '/community', viewport: 'mobile', navigation: 'Community and Leonida Elite links visible; Community opens free-account gate' });

    // Repeat all critical user-facing destinations at mobile width in the same session.
    for (const route of ['/players', '/elite', '/premium', '/community', '/progress', '/glitches', '/', '/content', '/news', '/socialboost-intel', '/socialboost-glitches', '/socialboost-cheats', '/socialboost-videos', '/socialboost-saved']) {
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
      if (route === '/glitches') await page.locator('.sb-auto-page').waitFor({ state: 'visible', timeout: 15000 });
      if (route === '/') await page.locator('#sb-auto-content-home').waitFor({ state: 'visible', timeout: 15000 });
      if (['/content','/news','/socialboost-intel','/socialboost-glitches','/socialboost-cheats','/socialboost-videos','/socialboost-saved'].includes(route)) {
        await page.locator('.sb-content-hub').waitFor({ state: 'visible', timeout: 15000 });
      }
      if (route === '/community') {
        await mobileHub.locator('#communityGuestGate').waitFor({ state: 'visible', timeout: 15000 });
      }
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
