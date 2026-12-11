import assert from 'node:assert/strict';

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
    await page.goto(base+'/atlas?lens=air&lang=id',{waitUntil:'domcontentloaded'});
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
