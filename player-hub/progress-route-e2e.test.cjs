const assert = require('node:assert/strict');
const fs = require('node:fs');
const { chromium } = require('playwright');

(async () => {
  const browser = await chromium.launch({ headless: true });
  const results = [];
  try {
    for (const viewport of [{ name: 'desktop', width: 1440, height: 1000 }, { name: 'mobile', width: 390, height: 844 }]) {
      const page = await browser.newPage({ viewport: { width: viewport.width, height: viewport.height }, locale: 'nl-NL' });
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      page.on('console', message => { if (message.type() === 'error' && !message.text().includes('report-only Content Security Policy')) errors.push(message.text()); });
      const response = await page.goto('https://player-test.socialboost.nl/#/progress', { waitUntil: 'networkidle', timeout: 60000 });
      await page.waitForSelector('.progress-page .stat-grid', { timeout: 20000 });
      await page.waitForTimeout(500);
      const report = await page.evaluate(() => {
        const progress = document.querySelector('.progress-page');
        const grids = [...progress.querySelectorAll('.stat-grid')];
        const cards = [...progress.querySelectorAll('.stat-card')];
        const rect = element => { const r = element.getBoundingClientRect(); return { x:r.x, y:r.y, width:r.width, height:r.height, right:r.right, bottom:r.bottom }; };
        const first = grids[0], second = grids[1], last = grids.at(-1);
        return {
          title: document.title,
          heading: document.querySelector('main h1, #view h1, h1')?.textContent?.trim() || '',
          progressText: progress.innerText.slice(0, 5000),
          viewportWidth: innerWidth,
          documentWidth: document.documentElement.scrollWidth,
          horizontalOverflow: document.documentElement.scrollWidth > innerWidth,
          progressRect: rect(progress),
          gridCount: grids.length,
          cardCount: cards.length,
          firstGridRect: first ? rect(first) : null,
          secondGridRect: second ? rect(second) : null,
          lastGridRect: last ? rect(last) : null,
          firstCardRects: cards.slice(0, 4).map(rect),
          wasted: /WASTED|That page does not exist/i.test(document.body.innerText)
        };
      });
      await page.screenshot({ path: `artifacts/progress-route-${viewport.name}.png`, fullPage: true });
      const result = { viewport: viewport.name, httpStatus: response?.status() ?? null, ...report, errors };
      results.push(result);
      assert.equal(result.httpStatus, 200, viewport.name + ': progress route must return HTTP 200');
      assert.equal(result.wasted, false, viewport.name + ': progress route must not show WASTED');
      assert.ok(result.gridCount >= 3, viewport.name + ': progress should show the grouped completion cards');
      assert.ok(result.cardCount >= 8, viewport.name + ': progress should show the saved progress categories');
      assert.equal(result.horizontalOverflow, false, viewport.name + ': progress must not overflow horizontally');
      assert.equal(errors.length, 0, viewport.name + ': no JavaScript errors: ' + errors.join('; '));
      await page.close();
    }
    fs.mkdirSync('artifacts', { recursive: true });
    fs.writeFileSync('artifacts/progress-route-report.json', JSON.stringify(results, null, 2));
    console.log(JSON.stringify({ passed: true, results }, null, 2));
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exit(1); });
