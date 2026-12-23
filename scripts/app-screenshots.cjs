// Real screenshots of the freshly built site for the Downloads page (guest view, no personal data).
// usage: node app-screenshots.cjs <base-url> <out-dir>   (needs playwright on NODE_PATH)
const { chromium } = require('playwright');
const [base, out] = process.argv.slice(2);
(async () => {
  require('fs').mkdirSync(out, { recursive: true });
  const b = await chromium.launch();
  for (const [name, route, viewport, sel] of [
    ['map', 'map', { width: 1280, height: 800 }, '.leaflet-container'],
    ['players', 'players', { width: 390, height: 802 }, '.sb-playerhub'],
  ]) {
    const ctx = await b.newContext({ viewport, deviceScaleFactor: name === 'players' ? 2 : 1, locale: 'nl-NL', serviceWorkers: 'block' });
    const pg = await ctx.newPage();
    await pg.goto(base + '/#/' + route, { waitUntil: 'networkidle', timeout: 60000 });
    await pg.waitForSelector(sel, { timeout: 30000 });
    await pg.waitForTimeout(6000);
    await pg.keyboard.press('Escape');
    await pg.addStyleTag({ content: '#sb-consent,[id^="sb-consent"],[class*="sb-consent"],#sb-app-banner{display:none!important}' });
    await pg.evaluate(() => document.querySelectorAll('dialog').forEach((d) => d.remove()));
    await pg.waitForTimeout(1500);
    await pg.screenshot({ path: `${out}/${name}.jpg`, type: 'jpeg', quality: 82 });
    await ctx.close();
  }
  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
