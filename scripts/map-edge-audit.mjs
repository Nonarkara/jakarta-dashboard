import assert from 'node:assert/strict';
import {gotoLive} from './live-audit-ready.mjs';

const regions = [
  {width:320,height:568},
  {width:390,height:844},
  {width:1024,height:820},
  {width:1440,height:900},
];

export async function auditMapEdge(browser, base, shots = '') {
  for (const lang of ['id','en']) {
    for (const viewport of regions) {
      const phone = viewport.width <= 390;
      const lens = phone ? 'air' : 'radar';
      const context = await browser.newContext({viewport,isMobile:true,hasTouch:true,reducedMotion:'reduce'});
      const page = await context.newPage();
      const date = '2026-12-10';
      const tiles = [base+'/map-edge-fixture/{z}/{x}/{y}.png'];
      const product = {available:true,source:'Map edge publisher',tier:'observation',date,dates:[date],tiles};
      await page.route('**/map-edge-fixture/**', route => route.fulfill({status:204}));
      await page.route('**/api/**', route => {
        if (new URL(route.request().url()).pathname === '/api/atlas/environment') {
          return route.fulfill({json:{
            products:[{id:'aerosol',...product}],
            radar:{...product,frames:[{observedAt:date+'T04:00:00Z',tiles}],coverageTiles:tiles},
          }});
        }
        return route.fulfill({status:503,json:{}});
      });
      const state = label => page.waitForFunction(({label,kind}) => document.body.dataset.lens === kind
        && document.querySelector('#atlas-observation-hud').dataset.product === label, {label,kind:lens});
      const observe = page.locator('.atlas-hud-details > summary');
      const quick = page.locator('.atlas-quick-details > summary');
      const evidence = page.locator('#atlas-lens-evidence > summary');
      // Doubled text grows the scale dock before the resize observer writes
      // --atlas-scale-clearance. Measuring in that gap reports an overlap
      // equal to the lag (a 52px dock against a 32px clearance is 20px) even
      // though the settled layout clears the scale. Wait for the clearance
      // the product itself publishes, then keep the overlap assertion.
      const scaleClear = () => page.waitForFunction(() => {
        const wrap = document.querySelector('.atlas-map-wrap');
        const dock = document.querySelector('.maplibregl-ctrl-bottom-left');
        const clearance = parseFloat(wrap ? getComputedStyle(wrap).getPropertyValue('--atlas-scale-clearance') : '');
        const height = dock?.getBoundingClientRect().height || 0;
        return height > 0 && Number.isFinite(clearance) && clearance + 0.5 >= height;
      }, null, { timeout: 5000 });
      const measure = () => page.evaluate(() => {
        const observation = document.querySelector('.atlas-hud-details > summary');
        const range = document.createRange();
        range.selectNodeContents(observation);
        const text = range.getBoundingClientRect(), chip = observation.getBoundingClientRect();
        const scale = document.querySelector('.maplibregl-ctrl-scale').getBoundingClientRect();
        const jump = document.querySelector('.atlas-quick').getBoundingClientRect();
        const horizontal = Math.min(scale.right,jump.right)-Math.max(scale.left,jump.left);
        const vertical = Math.min(scale.bottom,jump.bottom)-Math.max(scale.top,jump.top);
        return {
          font:parseFloat(getComputedStyle(observation).fontSize),
          labelOverflow:Math.max(0,text.right - Math.min(chip.right,innerWidth)),
          scaleOverlap:horizontal > 0 ? Math.max(0,vertical) : 0,
        };
      });
      try {
        await gotoLive(page, base+'/atlas?lang='+lang+'&lens='+lens, {waitUntil:'domcontentloaded'});
        await state(phone?'aerosol':'radar');
        await page.locator('#atlas-map > .maplibregl-canvas-container .maplibregl-canvas').waitFor({state:'visible'});
        await page.locator('.maplibregl-ctrl-scale').waitFor({state:'visible'});
        await page.locator('#atlas-map-loading').waitFor({state:'hidden'});
        await page.evaluate(() => document.fonts.ready);
        const ordinary = (await measure()).font;
        const enlarged = await page.addStyleTag({content:'html,body { -webkit-text-size-adjust:200% !important; text-size-adjust:200% !important; }'});
        await page.waitForFunction(size => parseFloat(getComputedStyle(document.querySelector('.atlas-hud-details > summary')).fontSize) >= 2*size,ordinary);
        if (phone) {
          await evidence.tap();
          assert.ok(await evidence.evaluate(node=>node.parentElement.open));
        }
        await scaleClear();
        let measured = await measure();
        assert.equal(measured.labelOverflow,0,'the complete Observation label fits');
        assert.equal(measured.scaleOverlap,0,'Quick jump leaves the scale clear');
        if (shots) await page.screenshot({path:shots+'/map-edge-'+viewport.width+'-'+lang+'.png'});
        if (viewport.width === 320 || viewport.width === 1024) {
          const mutant = await page.addStyleTag({content:phone
            ? 'body[data-lens="air"][data-air-reflow]:has(#atlas-lens-evidence[open]) .atlas-observation-hud { max-width:calc(100vw - min(240px, 62vw) - 28px); } .atlas-hud-details > summary { white-space:nowrap; }'
            : 'body.atlas-workbench .atlas-quick { bottom:30px; }'});
          measured = await measure();
          assert.ok((phone ? measured.labelOverflow : measured.scaleOverlap) > 10,'the prior CSS reproduces the defect');
          if (shots) await page.screenshot({path:shots+'/map-edge-original-'+viewport.width+'-'+lang+'.png'});
          await mutant.evaluate(node=>node.remove());
        }
        if (phone) await observe.tap();
        await page.locator('.atlas-hud-details').getByText(/edge publisher/).waitFor({state:'visible'});
        await page.locator('.atlas-hud-details').getByText(date,{exact:false}).waitFor({state:'visible'});
        await quick.tap();
        assert.ok(await quick.evaluate(node=>node.parentElement.open));
        await scaleClear();
        assert.equal((await measure()).scaleOverlap,0,'the open Quick jump also clears the scale');
        await quick.press('Enter');
        assert.equal(await quick.evaluate(node=>node.parentElement.open),false);
        await enlarged.evaluate(node=>node.remove());
        await page.waitForFunction(size=>parseFloat(getComputedStyle(document.querySelector('.atlas-hud-details > summary')).fontSize)===size,ordinary);
        await scaleClear();
        assert.equal((await measure()).scaleOverlap,0);
        console.log('PASS map edge at ordinary and doubled text',viewport.width,lang);
      } finally {
        await context.close();
      }
    }
  }
}
