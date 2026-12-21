import assert from 'node:assert/strict';
import {gotoLive} from './live-audit-ready.mjs';

export async function auditAirWaterStates(browser, base) {
  for (const [width,lang] of [[390,'id'],[1440,'en']]) {
    const id = lang==='id';
    const context = await browser.newContext({viewport:{width,height:844},reducedMotion:'reduce'});
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror',error=>errors.push(error.message));
    const checkedAt = new Date().toISOString();
    const now = Date.now();
    const hour = new Date(Math.floor(now/3600000)*3600000).toISOString();
    const future = new Date(now+3600000).toISOString();
    const issuedAt = new Date(now-3600000).toISOString();
    const staleAt = new Date(now-60000).toISOString();
    const wind = {available:true,contract:'wind-field-v1',checkedAt,hours:[hour],cellCount:1,requestedPoints:1,
      cells:[{lat:-6.2,lng:106.8,hours:[{validAt:hour,windMs:3,windFromDeg:170}]}]};
    const coast = {available:true,stale:false,contract:'coastal-v1',tier:'official-coastal-forecast',datum:null,
      issuedAt,validFrom:issuedAt,validTo:future,station:{code:'XJ001',name:'Tanjung Priok fixture',lng:106.88,lat:-6.10},
      points:[{validAt:hour,tideM:0,waveHeightM:null}]};
    const model = {available:true,grid:{air:{lat:-6.2,lng:106.8},wind:null},firstValidAt:hour,lastValidAt:hour,
      checkedAt,resolution:'CAMS fixture',times:[{validAt:hour,pm25:14,windMs:null}]};
    let airMode='malformed', coastalMode='refused';
    await page.route('**/api/**',route=>{
      const path = new URL(route.request().url()).pathname;
      if (path==='/api/atlas/wind-field') return route.fulfill({json:wind});
      if (path==='/api/atlas/air-timeline') return route.fulfill({json:airMode==='malformed'?{available:true,times:[null]}:model});
      if (path==='/api/atlas/coastal') {
        if(coastalMode==='refused')return route.fulfill({status:429,headers:{'retry-after':'47'},json:{}});
        if(coastalMode==='stale')return route.fulfill({status:503,json:{...coast,available:false,stale:true,validTo:staleAt}});
        return route.fulfill({json:coast});
      }
      return route.fulfill({status:503,json:{}});
    });
    const openEvidence = () => page.locator('#atlas-lens-evidence > summary').evaluate(node=>{if(!node.parentElement.open)node.click()});
    const canvasReady = () => page.locator('#atlas-map canvas').waitFor({state:'visible'});
    try {
      await gotoLive(page, base+'/atlas?lang='+lang+'&lens=air', {waitUntil:'domcontentloaded'});
      await canvasReady();
      await page.locator('#wind-compass').waitFor({state:'visible'});
      await openEvidence();
      const timeline=page.locator('#air-timeline-section');
      await timeline.locator('summary').press('Enter');
      await timeline.getByText(id?/tidak tersedia atau gagal validasi/:/unavailable or failed validation/).waitFor({state:'visible'});
      assert.ok(await page.locator('#wind-compass').isVisible(),'unreadable CAMS leaves the independent wind layer visible');
      airMode='valid';
      await timeline.getByRole('button',{name:id?/Coba lagi linimasa model/:/Retry model timeline/}).press('Enter');
      await timeline.getByText(/CAMS fixture/).waitFor({state:'visible'});
      await timeline.getByText(/14 µg\/m³/).waitFor({state:'visible'});
      await page.locator('.atlas-lenses button[data-lens="waterways"]').press('Enter');
      await openEvidence();
      const coastal=page.locator('details').filter({has:page.locator('summary').getByText(id?/Prakiraan pasang surut pesisir/:/Coastal tide forecast/)}).last();
      const coastalSummary=coastal.locator('summary').first();
      await coastalSummary.evaluate(node=>{if(!node.parentElement.open)node.click()});
      await coastal.getByText(/47/).first().waitFor({state:'visible'});
      coastalMode='stale';
      const retry=coastal.getByRole('button',{name:id?/Coba lagi sumber ini/:/Retry this source/});
      await retry.press('Enter');
      await coastal.getByText(id?/pesisir BMKG kedaluwarsa/:/coastal forecast is stale/).waitFor({state:'visible'});
      assert.equal(await coastal.locator('table').count(),0);
      coastalMode='valid';
      await retry.press('Enter');
      await coastal.getByText('Tanjung Priok fixture').waitFor({state:'visible'});
      assert.equal(await coastal.locator('tbody td').nth(1).textContent(),'0','publisher zero tide stays valid');
      assert.equal(await coastal.locator('tbody td').nth(2).textContent(),'—','unknown wave height remains missing');
      assert.deepEqual(errors,[]);
      console.log('PASS malformed timeline, independent wind, coastal refusal, stale edition and recovery',width,lang);
    } finally {
      await context.close();
    }
  }
}
