const assert = require('node:assert/strict');
const { chromium } = require('playwright');

(async () => {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const calls = [];
  const pageErrors = [];
  const shares = [];
  const blocks = [];
  let nextShareId = 1;
  let moderatorMode = false;
  const slug = 'AbCdEfGhIjKlMnOpQrStUv';
  const csrf = 'a'.repeat(64);

  page.on('pageerror', error => pageErrors.push(error.message));
  await page.route('**/api/v1/**', async route => {
    const request = route.request();
    const url = new URL(request.url());
    const path = url.pathname.replace('/api/v1', '');
    const method = request.method();
    let body = {};
    try { body = request.postDataJSON() || {}; } catch {}
    calls.push({ method, path, search: url.search, body, csrf: request.headers()['x-csrf-token'] || '' });

    const ok = data => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, data }) });
    const denied = (code, message) => route.fulfill({ status: 403, contentType: 'application/json', body: JSON.stringify({ ok: false, error: { code, message } }) });

    if (path === '/session') return ok({ authenticated: true, csrfToken: csrf, user: { email: 'community-qa@example.test' }, googleClientId: '' });
    if (path === '/admin/users') return denied('OWNER_REQUIRED', 'Geen eigenaarstoegang.');
    if (path === '/progression/missions') return ok({ daily: [], weekly: [] });
    if (path === '/profile' && method === 'GET') return ok({ profile: { gamertag: 'QA Player', avatar: '🎮', bio: 'Testprofiel', visibility: 'private', statsVisibility: [], elite: true } });
    if (path === '/progress') return ok({ progress: { discovered: ['locations/vice-city', 'locations/port-gellhorn'], 'trophies-earned': { 'first-steps': true } } });
    if (path === '/community/reports' && method === 'POST') return route.fulfill({ status: 202, contentType: 'application/json', body: JSON.stringify({ ok: true, data: { reported: true, message: 'Bedankt. Je melding is veilig doorgestuurd voor beoordeling.' } }) });
    if (path === '/community/blocks' && method === 'GET') return ok({ blocks: blocks.map(item => ({ ...item })) });
    if (path === '/community/blocks' && method === 'POST') { blocks.push({ public_slug: body.publicSlug, gamertag: 'Atlas Tester' }); return ok({ blocked: true }); }
    if (/^\\/community\\/blocks\\/[A-Za-z0-9_-]{22}$/.test(path) && method === 'DELETE') { const index = blocks.findIndex(item => item.public_slug === path.split('/').pop()); if (index >= 0) blocks.splice(index, 1); return ok({ unblocked: index >= 0 }); }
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
    if (path === '/community/players' && method === 'GET') return ok({ players: blocks.some(item => item.public_slug === slug) ? [] : [{ publicSlug: slug, gamertag: 'Atlas Tester', avatar: '🦈', bio: 'Openbare testspeler', following: false, favorite: false, elite: true }], count: blocks.length ? 0 : 1 });
    if (path === '/community/follows' && method === 'POST') return ok({ following: true });
    if (/^\/community\/follows\/[A-Za-z0-9_-]+$/.test(path) && method === 'DELETE') return ok({ following: false, changed: true });
    if (path === '/community/follows' && method === 'GET') return ok({ players: [] });
    if (path === '/community/favorites' && method === 'POST') return ok({ favorite: true });
    if (/^\/community\/favorites\/[A-Za-z0-9_-]+$/.test(path) && method === 'DELETE') return ok({ favorite: false, changed: true });
    if (path === '/community/favorites' && method === 'GET') return ok({ players: [] });
    if (path === '/community/feed') return ok({ items: [{ id: 1, title: 'Testontdekking', resourceType: 'discovery', items: [{ id: 'locations/vice-city', label: 'Vice City', category: 'Locatie' }], createdAt: '2026-12-12 20:00:00', player: { publicSlug: slug, gamertag: 'Atlas Tester', avatar: '🎮', elite: true } }] });
    if (path === '/community/moderation/queue') return moderatorMode ? ok({ shares: [{ id: 71, title: 'Ongewenste inzending', gamertag: 'Reported Player' }], reports: [{ id: 82, reason: 'Spam', status: 'pending', gamertag: 'Reported Player' }] }) : denied('MODERATOR_REQUIRED', 'Geen moderatorstoegang.');
    if (/^\/community\/moderation\/shares\/\d+$/.test(path) && method === 'POST') return ok({ moderated: true, status: body.decision === 'approve' ? 'approved' : 'rejected' });
    if (/^\/community\/moderation\/reports\/\d+$/.test(path) && method === 'POST') return ok({ updated: true, status: body.status });
    return denied('UNEXPECTED_TEST_ROUTE', 'Onverwachte testaanvraag: ' + method + ' ' + path + url.search);
  });

  try {
    // Exercise Community as a top-level page: no iframe or cross-frame route handoff.
    const routeResponse = await page.goto('https://player-test.socialboost.nl/#/community', { waitUntil: 'networkidle', timeout: 60000 });
    assert.equal(routeResponse.status(), 200, 'Community host route must load');
    await page.waitForURL('**/ux-demo.html?v=20261218-community-v7&view=community', { timeout: 15000 });
    assert.equal(await page.locator('iframe[title="Leonida Community"]').count(), 0, 'Community must not be nested in an iframe');
    await page.locator('#communityModal').waitFor({ state: 'visible', timeout: 15000 });
    assert.equal(await page.locator('body').evaluate(el => el.classList.contains('community-route')), true, 'Community route must use its dedicated page layout');
    assert.equal(await page.locator('header').evaluate(el => getComputedStyle(el).display), 'none', 'Community route must not show the dashboard header behind the page');
    assert.equal(await page.locator('main').evaluate(el => getComputedStyle(el).display), 'none', 'Community route must not show the dashboard behind the page');
    assert.equal(await page.locator('#communityBack').isVisible(), true, 'Community route must expose a return link');
    assert.equal(await page.locator('#communityBack').getAttribute('href'), '/#/players', 'Community return link must point directly to Mijn Leonida');
    await page.locator('#communityFeed .community-feed-item').waitFor({ state: 'visible', timeout: 10000 });
    await page.locator('#communityBack').click();
    await page.waitForURL('**/#/players', { timeout: 15000 }).catch(async error => {
      console.error('Community return-route diagnostic:', JSON.stringify({
        url: page.url(),
        hash: await page.evaluate(() => location.hash),
        frames: page.frames().map(frame => ({ url: frame.url(), name: frame.name() }))
      }));
      throw error;
    });

    // Exercise authenticated Community API flows on the actual standalone route.
    // The normal account CTA navigates to this route; it is not a modal launcher.
    const response = await page.goto('https://player-test.socialboost.nl/ux-demo.html?v=20261218-community-v7&view=community', { waitUntil: 'networkidle', timeout: 60000 });
    assert.equal(response.status(), 200, 'Standalone Community UX document must load');
    await page.waitForFunction(() => document.body.classList.contains('community-route'));
    await page.locator('#communityModal').waitFor({ state: 'visible', timeout: 15000 });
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
    assert.equal(await page.locator('#communityPlayerResults .community-player .community-elite-badge').count(), 1, 'server-verified Elite badge must appear on public player search results');
    assert.equal(await page.locator('#communityFeed .community-feed-item .community-elite-badge').count(), 1, 'server-verified Elite badge must appear in community feed items');
    await page.locator('#communityPlayerResults .community-player button').filter({ hasText: 'Volgen' }).click();
    await page.locator('#communityPlayerResults .community-player button').filter({ hasText: 'Favoriet' }).click();
    const reportCard = page.locator('#communityPlayerResults .community-player').first();
    await reportCard.getByRole('button', { name: 'Melden' }).click();
    await reportCard.locator('.community-report-form select[name="reason"]').selectOption('inappropriate');
    await reportCard.locator('.community-report-form textarea[name="details"]').fill('Testmelding voor moderatie.');
    await reportCard.locator('.community-report-form button[type="submit"]').click();
    await reportCard.getByText('veilig doorgestuurd voor beoordeling').waitFor({ state: 'visible' });
    assert(calls.some(call => call.method === 'POST' && call.path === '/community/reports' && call.body.reason === 'inappropriate' && call.body.publicSlug === slug), 'players must be able to report a public profile');

    const blockButton = page.locator('#communityPlayerResults .community-player').first().getByRole('button', { name: 'Blokkeren' });
    await blockButton.click();
    await page.locator('#communityPlayerResults .community-player').first().getByRole('button', { name: 'Bevestig blokkeren' }).click();
    await page.locator('#communityBlockedPlayers').getByText('Atlas Tester').waitFor({ state: 'visible' });
    assert(calls.some(call => call.method === 'POST' && call.path === '/community/blocks' && call.body.publicSlug === slug), 'players must be able to block another public player');
    await page.locator('#communityBlockedPlayers').getByRole('button', { name: 'Deblokkeren' }).click();
    await page.locator('#communityBlockedPlayers').getByText('Je hebt momenteel geen spelers geblokkeerd.').waitFor({ state: 'visible' });
    assert(calls.some(call => call.method === 'DELETE' && call.path === '/community/blocks/' + slug), 'players must be able to unblock a player');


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

    // Closing a standalone Community page must return to the application root.
    // A moderator is a separate authenticated session, so re-enter the standalone
    // route after switching the server-side mock identity instead of reopening a
    // dashboard account modal inside the standalone document.
    await page.keyboard.press('Escape');
    await page.waitForURL('**/#/players', { timeout: 15000 });
    moderatorMode = true;
    const moderatorResponse = await page.goto('https://player-test.socialboost.nl/ux-demo.html?v=20261218-community-v7&view=community', { waitUntil: 'networkidle', timeout: 60000 });
    assert.equal(moderatorResponse.status(), 200, 'Moderator Community page must load');
    await page.waitForFunction(() => document.body.classList.contains('community-route'));
    await page.locator('#communityModal').waitFor({ state: 'visible', timeout: 15000 });
    await page.locator('#communityModeration').waitFor({ state: 'visible' });
    await page.locator('#communityModerationQueue').getByText('Ongewenste inzending').waitFor({ state: 'visible' });
    await page.locator('#communityModerationQueue button').filter({ hasText: 'Goedkeuren' }).click();
    await page.locator('#communityModerationQueue button').filter({ hasText: 'Afgerond' }).click();
    assert(calls.some(call => call.method === 'POST' && call.path === '/community/moderation/shares/71' && call.body.decision === 'approve'), 'moderators must be able to approve community shares');
    assert(calls.some(call => call.method === 'POST' && call.path === '/community/moderation/reports/82' && call.body.status === 'resolved'), 'moderators must be able to resolve reports');
    assert.equal(await page.locator('#communityModeration').evaluate(el => el.hidden), false, 'authorized moderator must see moderation controls');
    assert.equal(pageErrors.length, 0, 'community flow must not produce JavaScript errors: ' + pageErrors.join('; '));

    await page.keyboard.press('Escape');
    await page.waitForURL('**/#/players', { timeout: 15000 });
    console.log(JSON.stringify({ passed: true, calls: calls.length, shareTypes: sharePosts.map(call => call.body.resourceType), pageErrors }, null, 2));
  } finally {
    await browser.close();
  }
})().catch(error => {
  console.error(error);
  process.exit(1);
});
