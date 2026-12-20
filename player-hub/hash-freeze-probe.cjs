// Diagnostic only (non-blocking in CI): does the native page freeze when the hash changes to #/players?
const { chromium } = require('playwright');
const { execSync } = require('node:child_process');
const MODE = process.argv[2] || 'players-blockimg';
const TARGET = MODE.startsWith('map') || MODE.startsWith('no-') || MODE==='none' || MODE.startsWith('x:') ? '#/map' : (MODE.startsWith('glitches') ? '#/glitches' : '#/players');
const BLOCK = true;
const BLOCKRE = MODE.startsWith('x:') ? new RegExp(MODE.slice(2)) : { 'no-playersjs': /\/players\.js/, 'no-playerscss': /\/players\.css/, 'no-content': /socialboost-content/, 'no-3p': null, 'none': /^$/ }[MODE];
const urls = [];
(async () => {
  console.log('PROBE mode', MODE, TARGET, 'blockImages=' + BLOCK);
  const browser = await chromium.launch({ headless: true, args: ['--disable-dev-shm-usage'] });
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, serviceWorkers: 'block' });
  const page = await context.newPage();
  const events = [];
  if (BLOCK) await page.route('**/*', route => ['image', 'media'].includes(route.request().resourceType()) ? route.abort() : route.fallback());
  await page.route('**/api/v1/session*', route => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, data: { available: true, authenticated: false, csrfToken: 'a'.repeat(64), googleClientId: '' } }) }));
  page.on('request', request => { const u = request.url(); if (/\.(js|css)(\?|$)/.test(u) || !u.startsWith('https://player-test.socialboost.nl')) urls.push(u.slice(0, 110)); });
  if (MODE.startsWith('no-') || MODE === 'none' || MODE.startsWith('x:')) await page.route('**/*', route => { const u = route.request().url(); const third = !u.startsWith('https://player-test.socialboost.nl'); if (MODE === 'no-3p' ? third : BLOCKRE.test(u)) return route.abort(); return route.fallback(); });
  page.on('crash', () => console.log('PROBE page crashed'));
  const cdp = await context.newCDPSession(page);
  cdp.on('Tracing.dataCollected', ({ value }) => { for (const e of value) events.push(e); });
  await cdp.send('Tracing.start', { transferMode: 'ReturnAsStream', categories: 'devtools.timeline,v8.execute,disabled-by-default-devtools.timeline' }).catch(error => console.log('PROBE trace start failed', error.message));
  await page.goto('https://player-test.socialboost.nl/', { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForTimeout(4000);
  
  const idle = await Promise.race([page.evaluate(() => 'idle ok'), new Promise(resolve => setTimeout(() => resolve('BUSY at idle (no hash change yet)'), 8000))]);
  console.log('PROBE idle check:', idle);
  const t0 = Date.now();
  const result = await Promise.race([
    page.evaluate(target => { location.hash = target; return 'hash set'; }, TARGET),
    new Promise(resolve => setTimeout(() => resolve('FROZEN after hash change'), 20000))
  ]);
  console.log('PROBE', result, Date.now() - t0, 'ms');
  if (String(result).startsWith('FROZEN')) {
    try { console.log('PROBE cpu', execSync("top -bn1 | head -14 | cut -c1-160").toString()); } catch { /* ignore */ }
    try {
      const done = new Promise(resolve => cdp.once('Tracing.tracingComplete', resolve));
      cdp.send('Tracing.end').catch(() => {});
      const complete = await Promise.race([done, new Promise(resolve => setTimeout(() => resolve(null), 20000))]);
      if (complete && complete.stream) {
        let text = '';
        for (let i = 0; i < 400; i += 1) { const chunk = await cdp.send('IO.read', { handle: complete.stream, size: 1000000 }); text += chunk.data; if (chunk.eof) break; }
        const parsed = JSON.parse(text.replace(/,\s*\]\s*\}?\s*$/, ']}').replace(/^\{?"traceEvents":/, '{"traceEvents":') || '{}');
        for (const e of (parsed.traceEvents || parsed)) events.push(e);
      } else console.log('PROBE trace did not complete');
    } catch (error) { console.log('PROBE trace read failed', error.message.slice(0, 120)); }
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
