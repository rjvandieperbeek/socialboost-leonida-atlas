'use strict';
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
      page.on('console', message => {
        if (message.type() === 'error' && !message.text().includes('report-only Content Security Policy')) errors.push(message.text());
      });
      const response = await page.goto('https://player-test.socialboost.nl/#/progress', { waitUntil: 'networkidle', timeout: 60000 });
      for (let attempt = 0; attempt < 3; attempt++) {
        const continueButton = page.getByText('Continue', { exact: true }).last();
        if (!(await continueButton.isVisible().catch(() => false))) break;
        await continueButton.click({ force: true });
        await page.waitForTimeout(300);
      }
      const privacyChoice = page.getByRole('button', { name: /alleen noodzakelijk/i }).first();
      if (await privacyChoice.isVisible().catch(() => false)) await privacyChoice.click({ force: true });
      assert.equal(response?.status(), 200, viewport.name + ': progress route must return HTTP 200');
      const frameSelector = 'iframe[title="Mijn Leonida — nieuwe interface"]';
      await page.locator(frameSelector).waitFor({ state: 'visible', timeout: 15000 });
      const hub = page.frameLocator(frameSelector);
      await hub.locator('#characterPanel').waitFor({ state: 'visible', timeout: 20000 });
      const report = await hub.locator('#characterPanel').evaluate(panel => {
        const tabs = [...panel.querySelectorAll('.character-tab')];
        return {
          heading: panel.querySelector('h2')?.textContent?.trim() || '',
          visible: panel.getBoundingClientRect().height > 0,
          tabCount: tabs.length,
          characters: tabs.map(tab => tab.dataset.character),
          selectedCharacter: tabs.find(tab => tab.getAttribute('aria-pressed') === 'true')?.dataset.character || null,
          horizontalOverflow: document.documentElement.scrollWidth > innerWidth,
          panelText: panel.innerText.slice(0, 1200)
        };
      });
      await page.screenshot({ path: `artifacts/progress-route-${viewport.name}.png`, fullPage: true });
      const result = { viewport: viewport.name, httpStatus: response.status(), ...report, errors };
      results.push(result);
      assert.match(result.heading, /Voortgang per personage/i, viewport.name + ': dedicated character progress must be opened');
      assert.equal(result.tabCount, 3, viewport.name + ': Jason, Lucia and Shared must all be available');
      assert.deepEqual(result.characters, ['jason', 'lucia', 'shared']);
      assert.equal(result.selectedCharacter, 'jason');
      assert.equal(result.horizontalOverflow, false, viewport.name + ': progress must not overflow horizontally');
      assert.deepEqual(errors, [], viewport.name + ': no JavaScript or console errors');
      await page.close();
    }
    fs.mkdirSync('artifacts', { recursive: true });
    fs.writeFileSync('artifacts/progress-route-report.json', JSON.stringify(results, null, 2));
    console.log(JSON.stringify({ passed: true, results }, null, 2));
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exit(1); });
