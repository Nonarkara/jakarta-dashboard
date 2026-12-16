import assert from 'node:assert/strict';
import {gotoLive} from './live-audit-ready.mjs';

export async function auditSynopticStates(browser, base) {
  for (const [width,lang] of [[390,'id'],[1440,'en']]) {
    const context = await browser.newContext({viewport:{width,height:900},reducedMotion:'reduce'});
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror',error=>errors.push(error.message));
    const now = new Date().toISOString();
    const hour = new Date(Math.floor(Date.now()/3600000)*3600000).toISOString();
    const rain = {points:[{id:'fixture',name:'Fixture rain',name_id:'Hujan uji',
      lat:-6.2,lng:106.8,available:true,validAt:now,next24hMm:0}]};
    const pressure = {available:true,checkedAt:now,hours:[hour],cellCount:4,requestedPoints:4,spacingKm:174,
      cells:[[-6,106],[-6,108],[-8,106],[-8,108]].map(([lat,lng],i)=>({
        lat,lng,hours:[{validAt:hour,mslpHpa:1000+i,wind850Ms:3,wind850FromDeg:170}],
      }))};
    let downloads = 0, mode = 'malformed', releaseResponse;
    const delayed = new Promise(resolve=>{releaseResponse=resolve;});
    await page.route('**/synoptic.js?*',route=>++downloads === 1 ? route.abort() : route.continue());
    await page.route('**/api/**',async route=>{
      const path = new URL(route.request().url()).pathname;
      if (path === '/api/atlas/rainfall') return route.fulfill({json:rain});
      if (path !== '/api/atlas/synoptic') return route.fulfill({status:503,json:{}});
      if (mode === 'malformed') return route.fulfill({json:{...pressure,hours:null}});
      if (mode === 'delay') await delayed;
      return route.fulfill({json:pressure});
    });
    const body = page.locator('#atlas-lens-body');
    const zero = body.getByRole('button',{name:lang==='id'?/Hujan uji · 0,0 mm/:/Fixture rain · 0\.0 mm/});
    const layer = body.getByRole('button',{name:/Retry pressure layer|Coba lagi lapisan tekanan/});
    const retry = body.getByRole('button',{name:/Retry pressure model|Coba lagi model tekanan/});
    const select = lens => page.locator('.atlas-lenses [data-lens="'+lens+'"]').press('Enter');
    const open = () => page.locator('#atlas-lens-evidence > summary').evaluate(node=>{if(!node.parentElement.open)node.click();});
    try {
      await gotoLive(page, base+'/atlas?lens=rain&lang='+lang, {waitUntil:'domcontentloaded'});
      await body.getByText(/The pressure layer could not load|Lapisan tekanan gagal dimuat/).waitFor({state:'attached'});
      await open();
      await layer.waitFor({state:'visible'});
      await zero.waitFor({state:'visible'});
      await layer.press('Enter');
      await retry.waitFor({state:'visible'});
      await zero.waitFor({state:'visible'});
      assert.equal(downloads,2,'retry retrieves the controller after an import failure');
      assert.equal(await body.locator('.synoptic-panel').count(),0,'malformed hours never become a field');
      mode = 'delay';
      const requested = page.waitForRequest(request=>new URL(request.url()).pathname==='/api/atlas/synoptic');
      await retry.press('Enter');
      await requested;
      await select('radar');
      const completed = page.waitForEvent('requestfinished',request=>new URL(request.url()).pathname==='/api/atlas/synoptic');
      releaseResponse();
      await completed;
      await page.evaluate(() => new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
      assert.equal(await page.locator('body').getAttribute('data-lens'),'radar');
      assert.equal(await body.locator('.synoptic-root').count(),0);
      assert.ok(await page.evaluate(()=>!mapInstance.getLayer('synoptic-isobars') && !mapInstance.getLayer('synoptic-low')));
      mode = 'valid';
      await select('rain');
      await body.locator('.synoptic-panel').waitFor({state:'attached'});
      await open();
      await body.locator('.synoptic-facts').getByText(/WIB/).waitFor({state:'visible'});
      await zero.waitFor({state:'visible'});
      assert.deepEqual(errors,[]);
      console.log('PASS pressure module retry, malformed pressure, lens switch and recovery',width,lang);
    } finally {
      releaseResponse();
      await context.close();
    }
  }
}
