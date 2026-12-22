const { setTimeout, clearTimeout } = require('node:timers');
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const { URL } = require('node:url');

(async () => {
  const browser = await chromium.launch({ headless: true, args: ['--disable-dev-shm-usage'] });
  // Block the host service worker so Playwright's API mocks also cover the native Player Hub.
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, serviceWorkers: 'block' });
  const page = await context.newPage();
  // Watchdog: if the run stalls, say where (diagnostics only; the test still fails).
  const progress = [];
  page.on('framenavigated', frame => { if (frame === page.mainFrame()) progress.push(Date.now() + ' nav ' + frame.url().slice(0, 120)); });
  page.on('console', message => { if (message.type() === 'error') progress.push(Date.now() + ' console.error ' + message.text().slice(0, 160)); });
  const watchdog = setTimeout(async () => {
    setTimeout(() => { console.error('DIAGNOSTIC WATCHDOG: hard exit (browser unresponsive to CDP)'); process.exit(1); }, 25000).unref();
    console.error('DIAGNOSTIC WATCHDOG: test stalled for 120s. Last events:', JSON.stringify(progress.filter(e => !/console.error/.test(e)).slice(-8)));
    try {
      const cdp = await context.newCDPSession(page);
      const paused = new Promise(resolve => cdp.on('Debugger.paused', event => resolve(event.callFrames.slice(0, 12).map(frame => (frame.functionName || '(anon)') + ' ' + frame.url.split('/').slice(-2).join('/') + ':' + (frame.location.lineNumber + 1) + ':' + frame.location.columnNumber))));
      cdp.send('Debugger.enable').then(() => cdp.send('Debugger.pause')).catch(() => {});
      const stack = await Promise.race([paused, new Promise(resolve => setTimeout(() => resolve('no JS running (not paused in 8s)'), 8000))]);
      console.error('DIAGNOSTIC WATCHDOG JS stack:', JSON.stringify(stack));
    } catch (error) { console.error('DIAGNOSTIC WATCHDOG cdp failed:', error.message); }
    try {
      console.error('DIAGNOSTIC WATCHDOG url:', page.url());
      const state = await Promise.race([page.evaluate(() => ({ active: document.body.className.slice(0, 120), community: !!document.querySelector('#sb-ph-community-tools:not([hidden])'), bottomnav: !!document.querySelector('#sb-ph-bottomnav'), screen: document.querySelector('.sb-playerhub')?.dataset.screen })), new Promise(resolve => setTimeout(() => resolve('page.evaluate hung'), 8000))]);
      console.error('DIAGNOSTIC WATCHDOG state:', JSON.stringify(state));
    } catch (error) { console.error('DIAGNOSTIC WATCHDOG evaluate failed:', error.message); }
    process.exit(1);
  }, 120000);
  watchdog.unref();
  const calls = [];
  const pageErrors = [];
  const shares = [];
  let nextShareId = 1;
  const slug = 'AbCdEfGhIjKlMnOpQrStUv';
  const csrf = 'a'.repeat(64);

  page.on('pageerror', error => pageErrors.push(error.message));
  await page.route('**/api/v1/**', async route => {
    const request = route.request();
    const url = new URL(request.url());
    const path = url.pathname.replace('/api/v1', '');
    const method = request.method();
    let body = {};
    try { body = request.postDataJSON() || {}; } catch { /* Requests without JSON bodies are expected. */ }
    calls.push({ method, path, search: url.search, body, csrf: request.headers()['x-csrf-token'] || '' });

    const ok = data => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, data }) });
    const denied = (code, message) => route.fulfill({ status: 403, contentType: 'application/json', body: JSON.stringify({ ok: false, error: { code, message } }) });

    if (path === '/session') return ok({ available: true, authenticated: true, csrfToken: csrf, user: { email: 'community-qa@example.test' }, googleClientId: '' });
    if (path === '/admin/users') return denied('OWNER_REQUIRED', 'Geen eigenaarstoegang.');
    if (path === '/progression/missions') return ok({ daily: [], weekly: [] });
    if (path === '/profile' && method === 'GET') return ok({ profile: { gamertag: 'QA Player', avatar: '🎮', bio: 'Testprofiel', visibility: 'private', statsVisibility: [] } });
    if (path === '/progress') return ok({ progress: { discovered: ['locations/vice-city', 'locations/port-gellhorn'], 'trophies-earned': { 'first-steps': true } } });
    if (path === '/community/shares/mine') return ok({ shares: shares.map(item => ({ ...item })) });
    if (path === '/community/shares' && method === 'POST') {
      const item = { id: nextShareId++, title: body.title, status: 'pending', moderation_note: null };
      shares.unshift(item);
      return ok({ submitted: true, status: 'pending', shareToken: 'b'.repeat(64), shareUrl: 'https://player-test.socialboost.nl/#/players?share=' + 'b'.repeat(64) });
    }
    if (/^\/community\/shares\/\d+$/.test(path) && method === 'DELETE') {
      const id = Number(path.split('/').pop());
      const item = shares.find(share => share.id === id);
      if (item) item.status = 'revoked';
      return ok({ revoked: Boolean(item) });
    }
    if (path === '/profile/privacy' && method === 'PUT') return ok({ saved: true, visibility: body.visibility, statsVisibility: body.statsVisibility || [], slug });
    if (path === '/profile/share-link') return ok({ url: 'https://player-test.socialboost.nl/#/players?public=' + slug });
    if (path === '/community/players' && method === 'GET') return ok({ players: [{ publicSlug: slug, gamertag: 'Atlas Tester', avatar: '🦈', bio: 'Openbare testspeler', following: false, favorite: false }], count: 1 });
    if (path === '/community/follows' && method === 'POST') return ok({ following: true });
    if (/^\/community\/follows\/[A-Za-z0-9_-]+$/.test(path) && method === 'DELETE') return ok({ following: false, changed: true });
    if (path === '/community/follows' && method === 'GET') return ok({ players: [] });
    if (path === '/community/blocks' && method === 'GET') return ok({ blocks: [] });
    if (/^\/community\/blocks\/[A-Za-z0-9_-]+$/.test(path) && method === 'DELETE') return ok({ unblocked: true });
    if (path === '/community/favorites' && method === 'POST') return ok({ favorite: true });
    if (/^\/community\/favorites\/[A-Za-z0-9_-]+$/.test(path) && method === 'DELETE') return ok({ favorite: false, changed: true });
    if (path === '/community/favorites' && method === 'GET') return ok({ players: [] });
    if (path === '/community/feed') return ok({ items: [{ id: 1, title: 'Testontdekking', resourceType: 'discovery', items: [{ id: 'locations/vice-city', label: 'Vice City', category: 'Locatie' }], createdAt: '2026-12-12 20:00:00', player: { publicSlug: slug, gamertag: 'Atlas Tester', avatar: '🎮' } }] });
    if (path === '/community/moderation/queue') return denied('MODERATOR_REQUIRED', 'Geen moderatorstoegang.');
    return denied('UNEXPECTED_TEST_ROUTE', 'Onverwachte testaanvraag: ' + method + ' ' + path + url.search);
  });

  // Fulfill session explicitly; the native Player Hub reads this before enabling account-only Community UI.
  await page.route('**/api/v1/session*', async route => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ ok: true, data: { available: true, authenticated: true, csrfToken: csrf, user: { email: 'community-qa@example.test' }, googleClientId: '' } })
    });
  });

  try {
    const response = await page.goto('https://player-test.socialboost.nl/ux-demo.html?community-e2e=1', { waitUntil: 'networkidle', timeout: 60000 });
    assert.equal(response.status(), 200, 'Mijn Leonida UX document must load');
    await page.locator('#menuToggle').click();
    const premiumNavigationLink = page.locator('#mainMenu a.menu-premium');
    assert.equal(await premiumNavigationLink.count(), 1, 'SocialBoost Premium must be present in the main navigation');
    assert.equal(await premiumNavigationLink.getAttribute('href'), '/#/premium', 'Premium navigation must use the existing Premium route');
    await page.locator('#mainMenu button[data-view="dash"]').click();
    await page.locator('#characterPanel').waitFor({ state: 'visible', timeout: 10000 });
    const dashboardVisuals = await page.evaluate(() => {
      const panel = document.getElementById('characterPanel');
      const badge = panel.querySelector('.character-head > .pill');
      const progressionIcon = document.querySelector('#dash .dashboard-progression-icon svg');
      const hero = document.querySelector('.hero');
      const badgeRect = badge.getBoundingClientRect();
      const iconRect = progressionIcon.getBoundingClientRect();
      return {
        panelWidth: panel.clientWidth,
        panelScrollWidth: panel.scrollWidth,
        badgeWidth: badgeRect.width,
        badgeHeight: badgeRect.height,
        progressionIconWidth: iconRect.width,
        progressionIconHeight: iconRect.height,
        progressionIconFill: hero.ownerDocument.defaultView.getComputedStyle(progressionIcon).fill,
        heroDecoration: hero.ownerDocument.defaultView.getComputedStyle(hero, '::after').content
      };
    });
    assert(dashboardVisuals.panelScrollWidth <= dashboardVisuals.panelWidth + 1, 'character progress panel must not overflow horizontally');
    assert(dashboardVisuals.badgeWidth <= 160 && dashboardVisuals.badgeHeight <= 42, 'Story Mode must render as a compact aligned badge, not an oversized circle');
    assert(dashboardVisuals.progressionIconWidth <= 28 && dashboardVisuals.progressionIconHeight <= 28, 'XP, level and streak icons must remain compact on desktop and mobile');
    assert.equal(dashboardVisuals.progressionIconFill, 'none', 'progression icons must use the Leonida outline style, not default black SVG fills');
    assert.equal(dashboardVisuals.heroDecoration, '""', 'dashboard hero must not render a fallback emoji silhouette');

    await page.waitForFunction(() => typeof window.__sbOpenLeonidaAccount === 'function');
    await page.evaluate(() => window.__sbOpenLeonidaAccount());
    await page.locator('#communityOpenButton').waitFor({ state: 'visible', timeout: 10000 });
    await page.locator('#communityOpenButton').click();
    await page.locator('#communityModal').waitFor({ state: 'visible', timeout: 10000 });
    await page.locator('#communityPlayerResults').waitFor({ state: 'visible' });
    await page.locator('#communityFeed .community-feed-item').waitFor({ state: 'visible', timeout: 10000 });
    await page.locator('#communityAchievementPicker button').waitFor({ state: 'visible', timeout: 10000 });

    assert.equal(await page.locator('#communityModeration').evaluate(el => el.hidden), true, 'moderation must stay hidden for a non-moderator');

    await page.locator('#communityPrivacyForm input[value="public"]').check();
    await page.locator('#communityPrivacyForm input[value="xp"]').check();
    await page.locator('#communityPrivacyForm button[type="submit"]').click();
    await page.waitForFunction(() => document.getElementById('communityPrivacyStatus').textContent.includes('openbaar'));
    await page.locator('#communityProfileLink').click();
    await page.waitForFunction(() => document.getElementById('communityPrivacyStatus').textContent.includes('Deelbare profielpagina'));

    await page.locator('#communityPlayerSearch input[name="q"]').fill('Atlas');
    await page.locator('#communityPlayerSearch button[type="submit"]').click();
    await page.locator('#communityPlayerResults .community-player').waitFor({ state: 'visible', timeout: 10000 });
    await page.locator('#communityPlayerResults .community-player button').filter({ hasText: 'Volgen' }).click();
    await page.locator('#communityPlayerResults .community-player button').filter({ hasText: 'Favoriet' }).click();

    const discoverySelect = page.locator('#communityShareForm select[name="discovery"]');
    await page.waitForFunction(() => document.querySelectorAll('#communityShareForm select[name="discovery"] option').length >= 3);
    await discoverySelect.selectOption(['locations/vice-city', 'locations/port-gellhorn']);
    const shareButton = page.locator('#communityShareForm button[type="submit"]');
    assert.equal(await shareButton.isEnabled(), true, 'selecting discoveries must enable the share action');
    await page.locator('#communityShareForm input[name="title"]').fill('Mijn favoriete plekken');
    await shareButton.click();
    await page.waitForFunction(() => document.getElementById('communityShareStatus').textContent.includes('wacht op moderatie'));
    await page.locator('#communityMyShares button').filter({ hasText: 'Intrekken' }).first().click();
    await page.waitForFunction(() => document.querySelector('#communityMyShares strong')?.textContent.includes('revoked'));

    await discoverySelect.selectOption('locations/vice-city');
    await page.locator('#communityShareForm input[name="title"]').fill('Mijn ontdekking');
    await shareButton.click();
    await page.waitForFunction(() => document.getElementById('communityShareStatus').textContent.includes('wacht op moderatie'));

    const achievementShareButton = page.locator('#communityAchievementPicker button').filter({ hasText: 'Delen' });
    await achievementShareButton.click();
    await page.waitForFunction(() => document.querySelector('#communityAchievementPicker button')?.textContent.includes('Ingestuurd'));

    const sharePosts = calls.filter(call => call.method === 'POST' && call.path === '/community/shares');
    assert(sharePosts.some(call => call.body.resourceType === 'collection' && call.body.items.length === 2), 'multiple discoveries must submit as a collection');
    assert(sharePosts.some(call => call.body.resourceType === 'discovery' && call.body.items.length === 1), 'one discovery must submit as a discovery');
    assert(sharePosts.some(call => call.body.resourceType === 'achievement'), 'unlocked achievements must be shareable');
    assert(calls.some(call => call.method === 'POST' && call.path === '/community/follows'), 'follow action must call the API');
    assert(calls.some(call => call.method === 'POST' && call.path === '/community/favorites'), 'favorite action must call the API');
    assert(calls.some(call => call.method === 'PUT' && call.path === '/profile/privacy'), 'privacy changes must be saved');
    assert(calls.filter(call => call.method !== 'GET').every(call => call.csrf === csrf), 'all write requests must include the CSRF token');
    assert.equal(pageErrors.length, 0, 'community flow must not produce JavaScript errors: ' + pageErrors.join('; '));

    await page.keyboard.press('Escape');
    await page.locator('#communityModal').waitFor({ state: 'hidden' });

    // Verify the same authenticated Community entry inside the native Player Hub, not only the UX demo.
    // Mock session at the fetch layer before native app scripts run; this avoids route/service-worker timing differences.
    await page.addInitScript((csrfToken) => {
      window.__nativeSessionMockHits = 0;
      const originalFetch = window.fetch.bind(window);
      window.fetch = async (input, init) => {
        const url = typeof input === 'string' ? input : (input && input.url) || '';
        if (url.includes('/api/v1/session')) {
          window.__nativeSessionMockHits += 1;
          return new globalThis.Response(JSON.stringify({
            ok: true,
            data: { available: true, authenticated: true, csrfToken, user: { email: 'community-qa@example.test' }, googleClientId: '' }
          }), { status: 200, headers: { 'Content-Type': 'application/json' } });
        }
        return originalFetch(input, init);
      };
    }, csrf);
    const nativeSessionResponses = [];
    const captureNativeSession = async response => {
      if (!response.url().includes('/api/v1/session')) return;
      nativeSessionResponses.push({ status: response.status(), body: await response.json().catch(() => null) });
    };
    page.on('response', captureNativeSession);
    const nativeConsole = [];
    page.on('console', message => { if (['error', 'warning'].includes(message.type())) nativeConsole.push(message.type() + ': ' + message.text().slice(0, 300)); });
    // Diagnostics only: if the page never settles, report which requests stay open or repeat.
    const pendingRequests = new Map();
    const requestCounts = new Map();
    page.on('request', request => { pendingRequests.set(request, Date.now()); const key = request.method() + ' ' + request.url().replace(/\?.*$/, ''); requestCounts.set(key, (requestCounts.get(key) || 0) + 1); });
    page.on('requestfinished', request => pendingRequests.delete(request));
    page.on('requestfailed', request => pendingRequests.delete(request));
    // Heavy decorative media (intro video, artwork) never settles on slow runners; the test checks UI, not media.
    await page.route('**/*', route => ['image', 'media'].includes(route.request().resourceType()) ? route.abort() : route.fallback());
    let nativeResponse;
    try {
      nativeResponse = await page.goto('https://player-test.socialboost.nl/#/players', { waitUntil: 'domcontentloaded', timeout: 60000 });
    } catch (error) {
      console.error('DIAGNOSTIC goto failed:', error.message.split('\n')[0]);
      console.error('DIAGNOSTIC open requests:', JSON.stringify([...pendingRequests.keys()].map(request => request.method() + ' ' + request.url().slice(0, 160)).slice(0, 12)));
      console.error('DIAGNOSTIC most repeated:', JSON.stringify([...requestCounts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6)));
      throw error;
    }
    assert.equal(nativeResponse?.status(), 200, 'native Player Hub host page must load for the authenticated Community test');
    // Wait for the host scripts, then enter the native Player Hub so its route and account code initialize.
    progress.push('step L228');
    await page.waitForTimeout(500);
    progress.push('step L229');
    await page.evaluate(() => { window.location.hash = '#/players'; });
    progress.push('step L230');
    await page.locator('#sb-ph-help-open').waitFor({ state: 'visible', timeout: 15000 });
    progress.push('step L231');
    await page.waitForFunction(() => window.__nativeSessionMockHits > 0, null, { timeout: 15000 }).catch(async () => {
      const info = await page.evaluate(() => ({
        hash: window.location.hash,
        bodyClass: document.body.className,
        dataPage: document.body.dataset.page || null,
        hasHub: Boolean(document.getElementById('sb-ph-help-open')),
        hasAuthStatus: Boolean(document.getElementById('sb-ph-auth-status')),
        hits: window.__nativeSessionMockHits || 0,
        fetchIsMock: String(window.fetch).includes('__nativeSessionMockHits'),
        mockHitsType: typeof window.__nativeSessionMockHits,
        fetchHead: String(window.fetch).replace(/\s+/g, ' ').slice(0, 110),
        sessionResourceEntries: window.performance.getEntriesByType('resource').filter(entry => entry.name.includes('/api/v1/session')).length,
        scriptsLoaded: Array.from(document.scripts).map(script => (script.src || '').split('/').pop()).filter(Boolean).slice(-8)
      })).catch(error => ({ evaluateError: error.message }));
      throw new Error('Native Player Hub never requested /api/v1/session. page: ' + JSON.stringify(info) + '; sessionCalls: ' + JSON.stringify(calls.filter(call => call.path === '/session')) + '; sessionResponses: ' + JSON.stringify(nativeSessionResponses) + '; pageErrors: ' + JSON.stringify(pageErrors) + '; console: ' + JSON.stringify(nativeConsole.slice(0, 12)));
    });
    progress.push('step L247');
    await page.waitForFunction(() => document.body.classList.contains('sb-my-leonida-active'));
    const consentChoice = page.getByText('Alleen noodzakelijk', { exact: true }).last();
    if (await consentChoice.count() && await consentChoice.isVisible().catch(() => false)) {
      await consentChoice.evaluate(element => element.click());
    }
    progress.push('step L252');
    await page.waitForFunction(() => {
      const link = document.getElementById('sb-ph-command-community');
      return Boolean(link && !link.hidden);
    }, null, { timeout: 15000 }).catch(async () => {
      const status = await page.locator('#sb-ph-auth-status').innerText().catch(() => 'status ontbreekt');
      const authFormHidden = await page.locator('#sb-ph-auth-form').evaluate(el => el.hidden).catch(() => null);
      const signedInHidden = await page.locator('#sb-ph-signed-in').evaluate(el => el.hidden).catch(() => null);
      const sessionCalls = calls.filter(call => call.path === '/session');
      const sessionMockHits = await page.evaluate(() => window.__nativeSessionMockHits || 0);
      throw new Error('Native Community entry remained hidden. Account status: ' + status + '; authFormHidden: ' + authFormHidden + '; signedInHidden: ' + signedInHidden + '; session mock hits: ' + sessionMockHits + '; mocked session calls: ' + JSON.stringify(sessionCalls) + '; session responses: ' + JSON.stringify(nativeSessionResponses));
    });
    // The host app may show its one-time spoiler prompt first; a player dismisses it (Escape) before tapping.
    for (let attempt = 0; attempt < 4; attempt += 1) {
      if (await page.locator('dialog[open]').count() === 0) break;
      await page.keyboard.press('Escape').catch(() => {});
      await page.waitForTimeout(350);
    }
    // On a phone Community is the fourth tab of the Mijn Leonida tab bar (the old hub bottom bar now lives in the site-wide bar): tap it the way a player does.
    progress.push('step L264');
    await page.locator('.sb-ph-tabs [data-bottomnav-community]').click();
    progress.push('step L265');
    await page.locator('#sb-ph-community-tools').waitFor({ state: 'visible', timeout: 15000 });
    progress.push('step L266');
    await page.locator('#sb-ph-community-feed').waitFor({ state: 'visible', timeout: 10000 });
    assert.equal(await page.locator('#sb-ph-moderation-panel').evaluate(el => el.hidden), true, 'native Player Hub moderation must remain hidden for a non-moderator');
    progress.push('step L268');
    await page.locator('#sb-ph-community-close').click();
    progress.push('step L269');
    await page.locator('#sb-ph-community-tools').waitFor({ state: 'hidden', timeout: 5000 });
    assert.equal(pageErrors.length, 0, 'native Player Hub Community must not produce JavaScript errors: ' + pageErrors.join('; '));

    console.log(JSON.stringify({ passed: true, nativeCommunity: true, calls: calls.length, shareTypes: sharePosts.map(call => call.body.resourceType), pageErrors }, null, 2));
  } catch (error) {
    const byPath = {};
    for (const call of calls) byPath[call.method + ' ' + call.path] = (byPath[call.method + ' ' + call.path] || 0) + 1;
    console.error('DIAGNOSTIC api calls by path:', JSON.stringify(byPath));
    try { console.error('DIAGNOSTIC renders:', JSON.stringify(await page.evaluate(() => ({ hubs: document.querySelectorAll('.sb-playerhub').length, navs: document.querySelectorAll('#sb-ph-bottomnav').length, renderCount: window.__sbRenderCount || null })))); } catch { /* page may be unreachable */ }
    throw error;
  } finally {
    await browser.close();
  }
})().catch(error => {
  console.error(error);
  // Surface the real failure as a readable GitHub Actions annotation (diagnostics only; the test still fails).
  const detail = String((error && error.message) || error).slice(0, 3500)
    .replace(/%/g, '%25').replace(/\r/g, '%0D').replace(/\n/g, '%0A');
  console.log('::error title=Community E2E failure::' + detail);
  process.exit(1);
});
