import assert from 'node:assert/strict';
import {gotoLive} from './live-audit-ready.mjs';

const dialogs = [
  ['weather-detail-dialog', '#forecast-location'],
  ['warnings-dialog', '#alerts-panel'],
  ['flood-dialog', '#flood-live'],
  ['mobility-dialog', '#route-search'],
  ['civic-dialog', '#civic-search'],
  ['official-dialog', '.modal-content a'],
  ['crm-dialog', '#crm-load'],
  ['sources-dialog', '#export'],
  ['explore-dialog', '#explore-search'],
];

export async function auditDashboardJourney(browser, base) {
  const layouts = [[320,'contrast'], [390,'light'], [768,'dark'], [1024,'contrast'], [1440,'light']];
  for (const [width, theme, lang] of layouts.flatMap(layout=>['id','en'].map(lang=>[...layout,lang]))) {
    const context = await browser.newContext({ viewport: { width, height: 900 }, hasTouch: width < 700, reducedMotion: 'reduce' });
    const page = await context.newPage();
    const requests = [];
    const errors = [];
    let healthMode = 'offline';
    let finishRoute;
    const routeGate = new Promise(resolve=>{finishRoute=resolve;});
    let routeFinished;
    const routeSettled = new Promise(resolve=>{routeFinished=resolve;});
    page.on('request', request => requests.push(new URL(request.url()).pathname));
    page.on('pageerror', error => errors.push(error.message));
    await page.addInitScript(value => localStorage.setItem('jakarta-atlas-theme', value), theme);
    await page.route('**/api/**', route => route.fulfill({ status: 503, json: {} }));
    await page.route('**/data/jakarta-v1/health.geojson*', route => {
      if (healthMode === 'offline') return route.abort('failed');
      if (healthMode === 'empty') return route.fulfill({ json: { features: [], count: 0, publisher: 'Jakarta Satu', retrievedAt: '2026-10-11' } });
      return route.continue();
    });
    await page.route('**/data/jakarta-v1/route-*.json*', async route => {
      await routeGate;
      try { await route.fulfill({response:await route.fetch({timeout:12000})}); }
      finally { routeFinished(); }
    });
    try {
      await gotoLive(page, base+'/?lang='+lang, { waitUntil: 'load', timeout: 45000 });
      await page.waitForFunction(() => !document.querySelector('#refresh').disabled);
      assert.equal(await page.locator('html').getAttribute('data-theme'), theme);
      const bootPaths = requests.filter(path => /\/(health\.geojson|transit\.json|civic\.json|ispu-reference\.json)$/.test(path));
      assert.deepEqual(bootPaths, [], 'the dashboard entry does not fetch unopened reference data');
      for (const [id, selector] of dialogs) {
        const menu = page.locator('#city-navigation > summary');
        const trigger = page.locator('#city-navigation [data-open="'+id+'"]');
        const opener = trigger.count().then(count => count ? trigger : page.locator('[data-open="'+id+'"]').first());
        const control = await opener;
        if (!(await control.evaluate(el=>el.checkVisibility())) && await menu.isVisible()) await menu.press('Enter');
        if (!(await control.evaluate(el=>el.checkVisibility())) && await page.locator('.city-controls > summary').isVisible()) await page.locator('.city-controls > summary').press('Enter');
        await control.press('Enter');
        const dialog = page.locator('#'+id);
        await dialog.locator(selector).first().waitFor({ state: 'visible' });
        const bounds = await dialog.evaluate(el => ({ width: el.scrollWidth, client: el.clientWidth, focused: el.contains(document.activeElement) }));
        assert.ok(bounds.width <= bounds.client + 1 && bounds.focused, id+' fits the viewport and owns keyboard focus');
        if (id==='mobility-dialog') {
          const request = page.waitForRequest(/\/data\/jakarta-v1\/route-[^/?]+\.json/, {timeout:15000});
          await dialog.locator('.route-result').first().press('Enter');
          await request;
        }
        if (id==='civic-dialog') {
          finishRoute();
          await routeSettled;
          await page.waitForLoadState('networkidle');
          assert.ok(await dialog.isVisible(), 'a delayed transit response keeps the active Civic dialog open');
          assert.equal(await page.locator('#selection-status').getAttribute('hidden'), '', 'a closed route cannot replace the map');

          const status=dialog.locator('#civic-results-status');
          await page.waitForFunction(() => /unavailable|tidak tersedia/i.test(document.querySelector('#civic-results-status').textContent));
          assert.doesNotMatch(await status.textContent(), /0 matching|0 rekaman/);
        }
        await dialog.evaluate(el => {
          el.addEventListener('close', () => { el.dataset.auditClosed = 'true'; }, { once:true });
        });
        await page.keyboard.press('Escape');
        await page.waitForFunction(id => document.getElementById(id).dataset.auditClosed === 'true', id);
        assert.ok(await dialog.evaluate(el => !el.open && !el.contains(document.activeElement)
          && document.activeElement !== document.body), id+' returns keyboard focus');
      }
      // Reopening the civic dialog explicitly retries the provider.
      healthMode = 'empty';
      const civic = page.locator('#city-navigation [data-open="civic-dialog"]');
      if (!(await civic.evaluate(el=>el.checkVisibility()))) await page.locator('#city-navigation > summary').press('Enter');
      await civic.press('Enter');
      await page.waitForFunction(() => /^0 /.test(document.querySelector("#civic-results-status").textContent), null, {timeout:6000}).catch(async error => {
        console.log("Civic recovery diagnostic", requests.filter(path=>path.includes("health")), await page.locator("#civic-results-status").textContent(), errors, await page.locator("#civic-dialog").evaluate(el=>el.open));
        throw error;
      });
      await page.keyboard.press('Escape');
      assert.equal(requests.filter(path => path.endsWith('/health.geojson')).length, 2);
      assert.deepEqual(errors, [], 'dashboard and atlas produce no page errors');
      console.log('PASS nine dashboard dialogs, deferred assets and civic recovery', width, lang, theme);
    } finally {
      finishRoute();
      await context.close();
    }
  }
}
