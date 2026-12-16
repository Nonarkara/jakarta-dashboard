import assert from 'node:assert/strict';
import {gotoLive} from './live-audit-ready.mjs';

const lenses = { radar:'radar', cloud:'himawari', water:'surface-water', recurring:'surface-water', night:'night-lights' };
const sample = '2026-12-10';
const waitForEvidence = async (page, phrase) => {
  await page.waitForFunction(text => document.querySelector('#atlas-lens-body')?.textContent.includes(text), phrase);
};

export async function auditImageryStates(browser, base) {
  for (const [width, lang] of [[390,'id'], [1440,'en']]) {
    const id = lang === 'id';
    const context = await browser.newContext({ viewport: { width, height: 900 }, reducedMotion: 'reduce' });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    const tiles = [base+'/fixture-imagery/{z}/{x}/{y}.png'];
    const sampleProduct = product => ({
      id: product, available: true, source: 'Publisher '+product, tier: 'observation',
      date: sample, dates: [sample, '2026-12-09'], tiles, maxzoom: 9,
    });
    const loaded = {
      products: [...new Set(Object.values(lenses))].filter(product => product!=='radar').map(sampleProduct),
      radar: { ...sampleProduct('radar'), frames: [{observedAt:sample+'T04:00:00Z',tiles}], coverageTiles: tiles },
    };
    let mode = 'empty';
    let allowInitial;
    const initial = new Promise(resolve=>{allowInitial=resolve;});
    const loading = id ? 'Memeriksa sumber citra' : 'Checking the imagery source';
    const noSource = id ? 'Sumber citra tidak tersedia' : 'Imagery source unavailable';
    const noProduct = id ? 'Citra terpilih tidak tersedia' : 'Selected imagery unavailable';
    await page.route('**/fixture-imagery/**', route=>route.fulfill({status:204}));
    await page.route('**/api/**', async route => {
      const endpoint = new URL(route.request().url()).pathname;
      if (endpoint !== '/api/atlas/environment') return route.fulfill({ status:503, json:{} });
      await initial;
      if (mode === 'empty') return route.fulfill({ json: {products:[],radar:{frames:[]}} });
      if (mode === 'malformed') return route.fulfill({ json: {...loaded,products:[{...loaded.products[0],dates:{}}]} });
      if (mode === 'unavailable') return route.fulfill({ status:503, json:{} });
      if (mode === 'offline') return route.abort('failed');
      if (mode === 'refused') return route.fulfill({ status:429, headers:{'retry-after':'47'}, json:{} });
      if (mode === 'partial') return route.fulfill({ json: {
        ...loaded, products:loaded.products.map(item=>item.id==='surface-water'?{...item,available:false,tiles:[]}:item),
      } });
      return route.fulfill({json:loaded});
    });

    const verifyLenses = async expected => {
      for (const [lens, product] of Object.entries(lenses)) {
        await page.locator('.atlas-lenses [data-lens="'+lens+'"]').press('Enter');
        await page.waitForFunction(id=>document.body.dataset.lens===id,lens);
        const phrase = typeof expected==='function' ? expected(product) : expected;
        await waitForEvidence(page, phrase);
        assert.equal(await page.locator('body').getAttribute('data-lens'),lens);
        assert.equal(await page.locator('#atlas-observation-hud').getAttribute('data-product'),
          phrase.startsWith('Publisher ') ? product : '');
      }
    };
    const refresh = async next => {
      mode = next;
      await page.locator('#atlas-environment-refresh').evaluate(button=>button.click());
    };

    try {
      await gotoLive(page, base+'/atlas?lang='+lang+'&lens=water', {waitUntil:'domcontentloaded'});
      await waitForEvidence(page, loading);
      allowInitial();
      await verifyLenses(noProduct);
      assert.doesNotMatch(await page.locator('#atlas-environment-status').textContent(),/No environmental overlay selected/);
      await refresh('refused');
      await verifyLenses('47');
      for (const state of ['unavailable','offline','malformed']) {
        await refresh(state);
        await verifyLenses(noSource);
      }
      await refresh('partial');
      await verifyLenses(product=>product==='surface-water' ? noProduct : 'Publisher '+product);
      await refresh('loaded');
      await verifyLenses(product=>'Publisher '+product);
      assert.match(await page.locator('#atlas-observation-hud').textContent(), new RegExp(sample+' UTC'));
      assert.deepEqual(errors,[]);
      console.log('PASS five imagery lens states and recovery', width, lang);
    } finally {
      allowInitial();
      await context.close();
    }
  }
}
