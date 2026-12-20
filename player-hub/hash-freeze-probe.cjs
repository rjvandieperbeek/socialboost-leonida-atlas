// Diagnostic only (non-blocking in CI): does the native page freeze when the hash changes to #/players?
const { chromium } = require('playwright');
const { execSync } = require('node:child_process');
const MODE = process.argv[2] || 'players-blockimg';
const TARGET = MODE.startsWith('map') ? '#/map' : (MODE.startsWith('glitches') ? '#/glitches' : '#/players');
const BLOCK = !MODE.endsWith('-allimg');
(async () => {
  console.log('PROBE mode', MODE, TARGET, 'blockImages=' + BLOCK);
  const browser = await chromium.launch({ headless: true, args: ['--disable-dev-shm-usage'] });
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, serviceWorkers: 'block' });
  const page = await context.newPage();
  const events = [];
  if (BLOCK) await page.route('**/*', route => ['image', 'media'].includes(route.request().resourceType()) ? route.abort() : route.fallback());
  await page.route('**/api/v1/session*', route => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, data: { available: true, authenticated: false, csrfToken: 'a'.repeat(64), googleClientId: '' } }) }));
  page.on('crash', () => console.log('PROBE page crashed'));
  const cdp = await context.newCDPSession(page);
  cdp.on('Tracing.dataCollected', ({ value }) => { for (const e of value) events.push(e); });
  await cdp.send('Tracing.start', { transferMode: 'ReportEvents', categories: 'devtools.timeline,v8.execute,disabled-by-default-devtools.timeline' }).catch(error => console.log('PROBE trace start failed', error.message));
  await page.goto('https://player-test.socialboost.nl/', { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForTimeout(4000);
  const t0 = Date.now();
  const result = await Promise.race([
    page.evaluate(target => { location.hash = target; return 'hash set'; }, TARGET),
    new Promise(resolve => setTimeout(() => resolve('FROZEN after hash change'), 20000))
  ]);
  console.log('PROBE', result, Date.now() - t0, 'ms');
  if (String(result).startsWith('FROZEN')) {
    try { console.log('PROBE cpu', execSync("top -bn1 | head -14 | cut -c1-160").toString()); } catch { /* ignore */ }
    const totals = new Map();
    for (const e of events) if (e.dur) totals.set(e.name, (totals.get(e.name) || 0) + e.dur / 1000);
    console.log('PROBE trace events', events.length, 'top by ms', JSON.stringify([...totals].sort((a, b) => b[1] - a[1]).slice(0, 12).map(([n, v]) => n + ':' + Math.round(v))));
    const last = events.filter(e => e.dur > 500000).slice(-5).map(e => ({ n: e.name, ms: Math.round(e.dur / 1000), a: JSON.stringify(e.args || {}).slice(0, 300) }));
    console.log('PROBE long tasks', JSON.stringify(last));
  } else {
    await page.locator('#sb-ph-help-open').waitFor({ state: 'visible', timeout: 15000 }).then(() => console.log('PROBE players view visible'), () => console.log('PROBE players view NOT visible'));
  }
  setTimeout(() => process.exit(0), 100);
})().catch(error => { console.log('PROBE error', error.message.split('\n')[0]); process.exit(0); });
