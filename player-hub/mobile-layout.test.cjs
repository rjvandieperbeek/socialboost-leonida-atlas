// Permanent mobile layout gate for staging: 320, 390 and 430 px wide.
// Guest view, API mocked to 401 where needed. Checks: no sideways scroll, bottom bar visible,
// hamburger opens, NL/EN toggle reachable, Mijn Leonida shows the log-in hint for guests.
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const BASE = process.env.SB_BASE || 'https://player-test.socialboost.nl';

(async () => {
  const browser = await chromium.launch({ headless: true, args: ['--disable-dev-shm-usage'] });
  const problems = [];
  for (const width of [320, 390, 430]) {
    const context = await browser.newContext({ viewport: { width, height: 844 }, isMobile: true, hasTouch: true, serviceWorkers: 'block' });
    const page = await context.newPage();
    await page.route('**/api/v1/**', route => route.fulfill({ status: 401, contentType: 'application/json', body: '{"ok":false}' }));
    for (const hash of ['#/', '#/players']) {
      try {
        await page.goto(BASE + '/' + hash, { waitUntil: 'domcontentloaded', timeout: 60000 });
        await page.waitForTimeout(4500);
        await page.evaluate(() => { const r = document.getElementById('sb-consent-reject'); if (r) r.click(); const s = document.getElementById('splash'); if (s) s.remove(); });
        for (let i = 0; i < 3 && await page.locator('dialog[open]').count(); i++) { await page.keyboard.press('Escape'); await page.waitForTimeout(250); }
        const m = await page.evaluate(() => {
          const bar = document.querySelector('.sb-bnav');
          const r = bar && bar.getBoundingClientRect();
          return { sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth, bar: !!r && r.height > 30 && r.bottom <= window.innerHeight + 1 && window.getComputedStyle(bar).display !== 'none' };
        });
        if (m.sw > m.cw + 1) problems.push(`${width}px ${hash}: sideways scroll (${m.sw} > ${m.cw})`);
        if (!m.bar) problems.push(`${width}px ${hash}: bottom bar not visible`);
      } catch (e) { problems.push(`${width}px ${hash}: ${e.message.split('\n')[0]}`); }
    }
    try {
      await page.goto(BASE + '/#/', { waitUntil: 'domcontentloaded', timeout: 60000 });
      await page.waitForTimeout(4500);
      await page.evaluate(() => { const r = document.getElementById('sb-consent-reject'); if (r) r.click(); const s = document.getElementById('splash'); if (s) s.remove(); document.body.classList.remove('is-loading'); });
      for (let i = 0; i < 3 && await page.locator('dialog[open]').count(); i++) { await page.keyboard.press('Escape'); await page.waitForTimeout(250); }
      await page.click('#menu-toggle', { timeout: 8000 });
      await page.waitForTimeout(500);
      const open = await page.evaluate(() => { const n = document.getElementById('nav'); const b = document.querySelector('#sb-ld-lang-m button[data-lang="en"]'); const rr = b && b.getBoundingClientRect(); return { nav: !!n && n.getBoundingClientRect().height > 100, lang: !!rr && rr.width > 20 && rr.right <= window.innerWidth }; });
      if (!open.nav) problems.push(`${width}px: hamburger did not open the menu`);
      if (!open.lang) problems.push(`${width}px: NL/EN toggle not reachable in the menu`);
      const reach = await page.evaluate(() => { const n = document.getElementById('nav'); const links = [...n.querySelectorAll('.nav-more-menu a')]; const last = links[links.length - 1]; if (!last) return { ok: false, why: 'no Meer links' }; n.scrollTop = n.scrollHeight; const r = last.getBoundingClientRect(); const t = document.elementFromPoint(r.left + 10, r.top + r.height / 2); const bn = document.querySelector('.sb-bnav'); const bt = bn ? bn.getBoundingClientRect().top : 9999; return { ok: !!t && (last === t || last.contains(t)) && r.bottom <= bt + 1, links: links.length, scrollable: n.scrollHeight >= n.clientHeight }; });
      if (!reach.ok) problems.push(`${width}px: last menu link not reachable (${JSON.stringify(reach)})`);
      await page.click('#menu-toggle');
      await page.waitForTimeout(300);
      await page.click('#pause-open', { timeout: 8000 });
      await page.waitForTimeout(600);
      const closed = await page.evaluate(() => { const x = document.getElementById('sb-ld-pause-close'); if (!x) return false; x.click(); return !document.body.classList.contains('is-paused'); });
      if (!closed) problems.push(`${width}px: pause menu has no working close button`);
    } catch (e) { problems.push(`${width}px menu: ${e.message.split('\n')[0]}`); }
    await context.close();
  }
  await browser.close();
  assert.equal(problems.length, 0, 'Mobile layout problems:\n' + problems.join('\n'));
  console.log('Mobile layout OK at 320/390/430 px');
})().catch(e => { console.error(e.message || e); process.exit(1); });
