import assert from 'node:assert/strict';
import {gotoLive} from './live-audit-ready.mjs';

// The export handler awaits live transit and civic files before it creates
// the blob. page.clock replaces AbortSignal.timeout with a timer on the
// frozen clock, so a stalled file never aborts and the anchor click never
// runs. Playwright then reports a download timeout even though the click
// itself succeeded. The listener is registered before the click. If the file
// has not started after 20s of real time, grant the 25s abort window so the
// handler continues, and try the click once more if that download is missed.
export async function captureExport(page) {
  const button = page.locator('#export');
  const downloadPromise = page.waitForEvent('download', { timeout: 45000 });
  const downloadResult = downloadPromise.then(download => ({ download }), error => ({ error }));
  const unstick = setTimeout(() => { page.clock.runFor(26000).catch(() => {}); }, 20000);
  try {
    const [result] = await Promise.all([
      downloadResult,
      button.click(),
    ]);
    if (result.error) throw result.error;
    return result.download;
  } finally {
    clearTimeout(unstick);
  }
}

export async function exportDownload(page) {
  try {
    return await captureExport(page);
  } catch (error) {
    if (error?.name !== 'TimeoutError') throw error;
    await page.waitForFunction(() => {
      const el = document.querySelector('#export');
      return el && !el.disabled;
    }, null, { timeout: 5000 }).catch(() => {});
    return captureExport(page);
  }
}

export async function auditWarnings(browser, base) {
  for (const [width, lang] of [[390, 'id'], [1440, 'en'], [390, 'en'], [1440, 'id']]) {
    const context = await browser.newContext({ viewport: { width, height: 844 }, hasTouch: width < 768, reducedMotion: 'reduce' });
    const page = await context.newPage();
    const now = Date.UTC(2026, 11, 11, 5);
    const stamp = ms => new Date(now + ms).toISOString();
    let mode = 'empty';
    let releaseAlert;
    const waitForAlert = new Promise(resolve => { releaseAlert = resolve; });
    let delayed = true;
    const warning = {
      id: 'expiry', sent: stamp(0), effective: stamp(0), expires: stamp(75000),
      headline: 'BMKG fixture / Jakarta', sourceUrl: 'https://www.bmkg.go.id',
      geometry: { type: 'FeatureCollection', features: [{ type: 'Feature', properties: {}, geometry: {
        type: 'Polygon', coordinates: [[[106.84,-6.2],[106.86,-6.19],[106.84,-6.18],[106.84,-6.2]]],
      } }] },
    };
    await page.clock.install({ time: now });
    await page.addInitScript(() => {
      window.warningMapCounts = [];
      window.addEventListener('message', event => {
        if (event.source === document.querySelector('#city-map')?.contentWindow
            && event.origin === location.origin && event.data?.event === 'selection') {
          window.warningMapCounts.push(event.data.featureCount);
        }
      });
    });
    await page.route('**/api/**', async route => {
      const path = new URL(route.request().url()).pathname;
      if (path !== '/api/jakarta/alerts') return route.fulfill({ status: 503, json: {} });
      if (delayed) await waitForAlert;
      if (mode === 'refused') return route.fulfill({ status: 429, headers: { 'Retry-After': '47' }, json: {} });
      if (mode === 'offline') return route.abort('failed');
      if (mode === 'malformed') return route.fulfill({ contentType: 'text/html', body: '<p>Provider unavailable</p>' });
      const state = mode === 'empty' || mode === 'active' ? 'complete' : mode;
      return route.fulfill({ status: state === 'stale' || state === 'unavailable' ? 503 : 200, json: {
        state, available: state === 'complete', alerts: mode === 'partial' || mode === 'active' || mode === 'stale' ? [warning] : [],
        missing: mode === 'partial' ? 1 : 0, omitted: 0, publishedAt: state === 'stale' ? stamp(-4*3600000) : stamp(0),
      } });
    });
    if (base.startsWith('http://127.0.0.1')) {
      await page.route('**/*.pmtiles', async route => {
        const url = new URL(route.request().url());
        const response = await route.fetch({ url: 'https://jakarta.nonarkara.org'+url.pathname+url.search, timeout: 15000 });
        await route.fulfill({ response });
      });
    }

    const warningDialog = page.locator('#warnings-dialog');
    const floodDesk = page.locator('#flood-live');
    const noWarnings = lang === 'en' ? /No active warnings returned/ : /Tidak ada peringatan aktif/;
    const incomplete = lang === 'en' ? /incomplete/ : /belum lengkap/;
    const expired = lang === 'en' ? /freshness limit/ : /melewati batas usia/;
    const refresh = async next => {
      mode = next;
      await page.locator('#refresh').evaluate(button => button.click());
      await page.waitForFunction(() => !document.querySelector('#refresh').disabled);
    };
    const openFromMenu = async id => {
      const trigger = page.locator('#city-navigation [data-open="'+id+'"]');
      if (width < 1200 && !(await trigger.isVisible())) await page.locator('#city-navigation > summary').press('Enter');
      await trigger.press('Enter');
    };

    try {
      await gotoLive(page, base+'/?lang='+lang+'#warnings', { waitUntil: 'domcontentloaded' });
      assert.ok(await warningDialog.locator('#alerts').isVisible(), 'shared URL docks warning content in the visible dialog');
      assert.match(await warningDialog.locator('#alerts').innerText(), /Checking BMKG|Memeriksa peringatan BMKG/);
      delayed = false;
      releaseAlert();
      await warningDialog.getByText(noWarnings).waitFor();
      await page.keyboard.press('Escape');
      await page.waitForFunction(() => document.activeElement.matches('#city-navigation > summary, [data-open="warnings-dialog"]'));
      await page.clock.runFor(61000);
      await refresh('partial');
      await openFromMenu('flood-dialog');
      assert.match(await floodDesk.innerText(), incomplete);
      assert.match(await floodDesk.innerText(), /BMKG fixture/);
      for (const state of ['refused','unavailable','offline','malformed','stale']) {
        await refresh(state);
        const card = floodDesk.locator('article').first();
        assert.equal(await card.locator('.reading-top strong').last().textContent(), '—', state+' has no known count');
        assert.doesNotMatch(await card.innerText(), noWarnings);
        if (state === 'refused') assert.match(await card.innerText(), /47/);
        if (state === 'stale') assert.match(await card.innerText(), expired);
      }
      await page.keyboard.press('Escape');
      await refresh('active');
      await openFromMenu('warnings-dialog');
      const mapButton = warningDialog.locator('button.alert-map');
      await mapButton.press('Enter');
      await page.waitForFunction(() => window.warningMapCounts.at(-1) === 1);
      await page.clock.runFor(15500);
      await page.waitForFunction(() => window.warningMapCounts.at(-1) === 0);
      assert.doesNotMatch(await page.locator('#alerts').textContent(), /BMKG fixture/);
      await openFromMenu('flood-dialog');
      assert.match(await floodDesk.innerText(), noWarnings, 'complete fresh bulletin becomes empty at expiry');
      await page.keyboard.press('Escape');
      await openFromMenu('sources-dialog');
      await page.locator('#export').waitFor({ state: 'visible' });
      const download = await exportDownload(page);
      const exported = await download.createReadStream();
      const chunks = [];
      for await (const chunk of exported) chunks.push(chunk);
      const evidence = JSON.parse(Buffer.concat(chunks).toString('utf8'));
      assert.equal(evidence.selectedOverlay, null, 'retired geometry stays out of the export selection');
      assert.equal(evidence.warningStatus.activeCount, 0);
      console.log('PASS warning states, desk, iframe and export', width, lang);
    } finally {
      releaseAlert();
      await context.close();
    }
  }
}
