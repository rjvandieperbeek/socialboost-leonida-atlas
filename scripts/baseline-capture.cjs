const { chromium, webkit, devices } = require('playwright');
const fs = require('fs');
const BASE = 'https://player-test.socialboost.nl';
const out = process.argv[2];
const PAGES = [
  ['home', '/'], ['players-vandaag', '/players'], ['players-mijn-reis', '/players', 'Mijn reis'], ['players-profiel', '/players', 'Profiel'],
  ['atlas-map', '/map'], ['field-manual', '/manual'], ['encyclopedia', '/encyclopedia'], ['content', '/content'], ['glitches', '/glitches'],
  ['premium-elite', '/premium'], ['socialboost-intel', '/socialboost-intel'], ['tracker', '/tracker'], ['trophies', '/trophies']
];
const VIEWS = [['desktop1440', { viewport: { width: 1440, height: 900 } }], ['laptop1280', { viewport: { width: 1280, height: 800 } }], ['mobile390', { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }]];
(async () => {
  const results = { capturedAt: new Date().toISOString(), sha: process.env.GITHUB_SHA, base: BASE, pages: [], api: [] };
  const b = await chromium.launch();
  for (const [vname, vopts] of VIEWS) {
    for (const [name, path, tab] of PAGES) {
      const ctx = await b.newContext(vopts); const p = await ctx.newPage();
      const errs = [], failed = [], bad = [];
      p.on('pageerror', e => errs.push(e.message.slice(0, 160)));
      p.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text().slice(0, 160)); });
      p.on('requestfailed', r => { if (!/\.(mp4|webm)$/.test(r.url()) && !/googletagmanager|google-analytics|youtube/.test(r.url())) failed.push(r.url().replace(BASE, '').slice(0, 100) + ' ' + (r.failure() && r.failure().errorText)); });
      p.on('response', r => { if (r.status() >= 400) bad.push(r.status() + ' ' + r.url().replace(BASE, '').slice(0, 100)); });
      const rec = { view: vname, page: name, path };
      try {
        const resp = await p.goto(BASE + path, { waitUntil: 'domcontentloaded', timeout: 45000 });
        rec.http = resp && resp.status();
        await p.waitForTimeout(6500);
        await p.evaluate(() => document.getElementById('sb-consent-reject')?.click()).catch(() => {});
        for (let i = 0; i < 3; i++) { if (!(await p.locator('dialog[open]').count())) break; await p.keyboard.press('Escape'); await p.waitForTimeout(250); }
        if (tab) { await p.locator('.sb-ph-tabs a', { hasText: tab }).first().click({ timeout: 5000 }).catch(e => { rec.tabClickError = String(e.message).slice(0, 80); }); await p.waitForTimeout(1200); }
        rec.title = await p.title();
        const info = await p.evaluate(() => ({ text: document.body.innerText.replace(/\s+/g, ' ').slice(0, 220), len: document.body.innerText.length, overflowX: document.documentElement.scrollWidth - window.innerWidth, wasted: /WASTED|BUSTED|could not be loaded|niet beschikbaar/i.test(document.body.innerText), url: location.pathname }));
        Object.assign(rec, info);
        await p.screenshot({ path: `${out}/screens/${vname}-${name}.png`, fullPage: false });
      } catch (e) { rec.error = String(e.message).slice(0, 160); }
      rec.jsErrors = errs.slice(0, 6); rec.failedRequests = failed.slice(0, 6); rec.badResponses = bad.slice(0, 6);
      results.pages.push(rec); await ctx.close();
    }
  }
  await b.close();
  const wk = await webkit.launch(); const wctx = await wk.newContext({ ...devices['iPhone 13'] }); const wp = await wctx.newPage();
  await wp.goto(BASE + '/players', { waitUntil: 'domcontentloaded', timeout: 45000 }); await wp.waitForTimeout(8000);
  results.iphoneWebkit = await wp.evaluate(() => ({ len: document.body.innerText.length, wasted: /WASTED|BUSTED|could not be loaded/i.test(document.body.innerText), hasHub: !!document.querySelector('.sb-playerhub') }));
  await wp.screenshot({ path: `${out}/screens/iphone-webkit-players.png` }); await wk.close();
  for (const ep of ['/api/health.json', '/api/wiki.json', '/api/wiki.gzbin', '/api/manual.json', '/api/media.json', '/api/v1/session', '/api/v1/progression', '/api/v1/community/feed', '/data/auto_clips.json', '/data/auto_news.json', '/content/socialboost_videos.json', '/content/socialboost_news.json', '/scripts/socialboost-clips.json', '/premium', '/robots.txt', '/sitemap.xml']) {
    try { const r = await fetch(BASE + ep); const buf = await r.arrayBuffer(); results.api.push({ ep, status: r.status, bytes: buf.byteLength, type: r.headers.get('content-type') }); } catch (e) { results.api.push({ ep, error: String(e.message).slice(0, 80) }); }
  }
  fs.writeFileSync(`${out}/results.json`, JSON.stringify(results, null, 1));
  console.log('pages', results.pages.length, 'bad', results.pages.filter(r => r.error || r.wasted || (r.jsErrors || []).length).length);
})();
