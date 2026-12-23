const { chromium } = require('playwright');
(async () => {
  require('fs').mkdirSync('shots', { recursive: true });
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true, locale: 'en-US', serviceWorkers: 'block' });
  const pg = await ctx.newPage();
  for (const route of ['', 'map', 'players', 'tracker', 'trophies', 'leonida-start', 'premium']) {
    const name = route || 'home';
    try {
      await pg.goto('https://socialboost.nl/' + route, { waitUntil: 'networkidle', timeout: 60000 });
      await pg.waitForTimeout(3000);
      await pg.evaluate(async () => { document.querySelectorAll('dialog').forEach((d) => d.remove()); if (window.I18n) await window.I18n.use('en'); });
      const en = pg.getByText('EN', { exact: true }).first();
      if (await en.isVisible().catch(() => false)) await en.click().catch(() => {});
      await pg.waitForTimeout(4000);
      await pg.addStyleTag({ content: 'dialog,#sb-app-banner,[id^="sb-consent"],[class*="sb-consent"]{display:none!important}' });
      await pg.screenshot({ path: `shots/${name}.png` });
      await pg.screenshot({ path: `shots/${name}-full.jpg`, type: 'jpeg', quality: 80, fullPage: true });
      console.log(name, 'ok', (await pg.title()));
    } catch (e) { console.log(name, 'failed', e.message.slice(0, 120)); }
  }
  await b.close();
})();
