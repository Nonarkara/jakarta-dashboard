import assert from 'node:assert/strict';
import {gotoLive} from './live-audit-ready.mjs';

export async function auditWindClearance(browser, base) {
  const context = await browser.newContext({ viewport: { width: 320, height: 568 }, hasTouch: true, reducedMotion: 'reduce' });
  const page = await context.newPage();
  const now = Date.now();
  const validAt = new Date(Math.floor(now/3600000)*3600000).toISOString();
  const hours = [validAt];
  await page.route('**/api/atlas/wind-field*',route=>route.fulfill({json:{
    available:true, contract:'wind-field-v1', checkedAt:new Date(now).toISOString(),
    hours, requestedPoints:1, cellCount:1, spacingKm:8,
    cells:[{lat:-6.2,lng:106.8,hours:[{validAt,windMs:3,windFromDeg:170}]}],
  }}));
  try {
    await gotoLive(page, base+'/atlas?lens=air&lang=id', {waitUntil:'domcontentloaded'});
    await page.locator('#atlas-map canvas').waitFor({state:'visible'});
    await page.locator('#wind-not-pollution-chip').waitFor({state:'visible'});
    await page.locator('#wind-compass').waitFor({state:'visible'});
    await page.locator('#atlas-lens-evidence > summary').press('Enter');
    const read = () => page.evaluate(() => {
      const q = selector => document.querySelector(selector).getBoundingClientRect();
      const jump = q('.atlas-quick summary'), chip = q('#wind-not-pollution-chip');
      const compass = q('#wind-compass'), panel = q('.atlas-lens-popup');
      const overlap = (a,b) => Math.min(a.right,b.right)>Math.max(a.left,b.left)
        ? Math.max(0,Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)) : 0;
      return { quickJump:overlap(jump,chip), compass:overlap(compass,chip), evidence:overlap(panel,compass) };
    });
    assert.deepEqual(await read(),{quickJump:0,compass:0,evidence:0},'wind readout sits between the panel and Quick jump');
    const before = await page.addStyleTag({content: `
      body.atlas-workbench[data-lens="air"] .wind-chip {bottom:64px}
      body.atlas-workbench[data-lens="air"] .wind-compass {bottom:96px}
      body.atlas-workbench[data-lens="air"] .atlas-lens-popup {max-height:calc(100svh - 272px)}
    `});
    assert.ok((await read()).quickJump>2,'restoring the prior offset overlaps the Indonesian Quick jump');
    await before.evaluate(el=>el.remove());
    await page.setViewportSize({width:341,height:640});
    assert.deepEqual(await read(),{quickJump:0,compass:0,evidence:0},'expanded evidence leaves the wrapped compass clear just above the 340 px breakpoint');
    console.log('PASS wind note and Quick jump clearance at 320 px, original offsets fail');
  } finally {
    await context.close();
  }
}

export async function auditWindTextReflow(browser, base) {
  for (const lang of ['id', 'en']) {
    const context = await browser.newContext({ viewport:{width:320,height:568}, isMobile:true, hasTouch:true, reducedMotion:'reduce' });
    const page = await context.newPage();
    const checkedAt = new Date().toISOString();
    const hour = new Date(Math.floor(Date.now()/3600000)*3600000).toISOString();
    const hours = [hour];
    await page.route('**/api/atlas/wind-field*', route => route.fulfill({json:{
      available:true, contract:'wind-field-v1', checkedAt, hours, cellCount:1, requestedPoints:1, spacingKm:8,
      cells:[{lat:-6.2,lng:106.8,hours:[{validAt:hour,windMs:3,windFromDeg:170}]}],
    }}));
    try {
      await gotoLive(page, base+'/atlas?lens=air&lang='+lang, {waitUntil:'domcontentloaded'});
      const compass = page.locator('#wind-compass');
      await compass.waitFor({state:'visible'});
      const enlarged = await page.addStyleTag({content:'html,body { -webkit-text-size-adjust:200% !important; text-size-adjust:200% !important; }'});
      await page.waitForFunction(() => document.body.hasAttribute('data-air-reflow'));
      for (const viewport of [{width:320,height:568},{width:390,height:844}]) {
        await page.setViewportSize(viewport);
        await page.waitForFunction(() => {
          const selected = document.querySelector('.atlas-lenses [aria-pressed="true"]')?.getBoundingClientRect();
          const evidence = document.querySelector('#atlas-lens-evidence > summary').getBoundingClientRect();
          const strip = document.querySelector('.atlas-lenses').getBoundingClientRect();
          return selected && selected.left >= evidence.right-1 && selected.right <= strip.right+1;
        });
        const summary = page.locator('#atlas-lens-evidence > summary');
        const quick = page.locator('.atlas-quick-details > summary');
        await summary.tap();
        await page.locator('#wind-field-section #wind-compass').waitFor({state:'visible'});
        const fits = await page.evaluate(() => {
          const rect = selector => document.querySelector(selector).getBoundingClientRect();
          const panel = rect('.atlas-lens-popup');
          const scale = document.querySelector('.maplibregl-ctrl-scale');
          return (!scale || rect('#atlas-areas').bottom <= scale.getBoundingClientRect().top) &&
            panel.top >= rect('.atlas-layers summary').bottom &&
            panel.bottom <= rect('#atlas-areas').top && panel.width <= innerWidth &&
            document.documentElement.scrollWidth <= innerWidth;
        });
        assert.ok(fits, 'evidence sits between the map controls and Quick jump');
        await compass.scrollIntoViewIfNeeded();
        assert.match(await compass.textContent(), /WIB/);
        assert.match(await page.locator('#wind-field-section #wind-not-pollution-chip').textContent(), /not pollution|bukan pencemaran/);
        if (viewport.width === 320) {
          const originalOccludes = await page.evaluate(() => {
            document.body.removeAttribute('data-air-reflow');
            window.dispatchEvent(new Event('atlas:air-reflow'));
            const box = document.querySelector('#wind-compass').getBoundingClientRect();
            const quick = document.querySelector('.atlas-quick-details > summary').getBoundingClientRect();
            const occludes = Math.min(box.right,quick.right)>Math.max(box.left,quick.left) && Math.min(box.bottom,quick.bottom)>Math.max(box.top,quick.top);
            document.body.setAttribute('data-air-reflow','');
            window.dispatchEvent(new Event('atlas:air-reflow'));
            return occludes;
          });
          assert.ok(originalOccludes, 'restoring the floating compass reproduces the enlarged-text defect');
        }
        await quick.tap();
        await page.waitForFunction(() => document.querySelector('.atlas-quick-details').open && !document.querySelector('#atlas-lens-evidence').open);
        await quick.tap();
        await page.waitForFunction(() => !document.querySelector('.atlas-quick-details').open);
      }
      await enlarged.evaluate(el=>el.remove());
      await page.waitForFunction(() => !document.body.hasAttribute('data-air-reflow') &&
        document.querySelector('.atlas-map-wrap > #wind-compass'));
      console.log('PASS 200% Air evidence, Quick jump and normal layout restoration',lang);
    } finally {
      await context.close();
    }
  }
}
