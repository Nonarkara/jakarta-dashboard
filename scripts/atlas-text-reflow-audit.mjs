import assert from 'node:assert/strict';
import {gotoLive} from './live-audit-ready.mjs';

const phone = { width: 390, height: 844 };
const controls = {
  header: '.atlas-menu > summary',
  evidence: '#atlas-lens-evidence > summary',
  layers: '.atlas-layers summary',
  watch: '.atlas-watch-shell > summary',
  quick: '.atlas-quick-details > summary',
};

function measure(selectors) {
  const width = document.documentElement.clientWidth;
  const bounds = Object.fromEntries(Object.entries(selectors).map(([key, selector]) => {
    const element = document.querySelector(selector);
    const rect = element.getBoundingClientRect();
    return [key, { left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom }];
  }));
  const clipped = Object.entries(bounds).filter(([, rect]) =>
    rect.left < -1 || rect.right > width + 1 || rect.top < 0 || rect.bottom > innerHeight
  ).map(([key]) => key);
  const intersects = (a, b) => Math.min(a.right, b.right) > Math.max(a.left, b.left)
    && Math.min(a.bottom, b.bottom) > Math.max(a.top, b.top);
  const dock = document.querySelector('.atlas-quick').getBoundingClientRect();
  const navigationOverlap = [...document.querySelectorAll('.maplibregl-ctrl-bottom-right .maplibregl-ctrl-group button')]
    .some(button => intersects(dock, button.getBoundingClientRect()));
  return {
    width, scrollWidth: document.documentElement.scrollWidth, clipped,
    // At 430px and below the city watch sits in the closed Controls menu, where
    // it still reports a rectangle. Hidden anywhere else is a lost action.
    overlap: document.querySelector(selectors.watch).checkVisibility({ visibilityProperty: true })
      ? intersects(bounds.layers, bounds.watch)
      : !document.querySelector(selectors.watch).closest('#atlas-menu'), navigationOverlap,
  };
}

export async function auditAtlasTextReflow(browser, base) {
  const context = await browser.newContext({ viewport: phone, isMobile: true, hasTouch: true, reducedMotion: 'reduce' });
  try {
    const page = await context.newPage();
    await gotoLive(page, base + '/atlas?lang=id', { waitUntil: 'domcontentloaded', timeout: 45000 });
    // The Around Here card is the whole point of the overlap check below, and
    // it does not exist until an environmental layer is chosen — renderObservationHud
    // hides the aside while no product is selected. So the check has to reach
    // that state first.
    //
    // An earlier version tried to shortcut it by calling
    // `window.renderEnvironmentEvidence`, which app.js never exposed: it is a
    // plain declaration, so both calls did nothing, the card never appeared, and
    // `boundingBox()` returned null while the comment claimed the calls
    // prevented a vacuous pass. Removing them made the audit fail honestly
    // instead of passing on nothing.
    //
    // The state is set through the page's OWN change handler — the same two
    // lines selectCityLens runs — rather than by tapping a lens or opening the
    // Data & sources drawer. Both of those are real reader paths, and both
    // perturb the very geometry this audit measures: the lens strip scrolls the
    // page to bring its button into view, and the drawer covers the map. A
    // measurement taken after either would be of a state the assertions below
    // were not written for.
    await page.waitForFunction(
      () => typeof environmentData !== 'undefined' && environmentData?.products?.some(p => p.available),
      null,
      { timeout: 45000 },
    );
    const layer = await page.evaluate(() => environmentData.products.find(p => p.available).id);
    await page.evaluate((id) => {
      const select = document.getElementById('atlas-environment-layer');
      select.value = id;
      select.dispatchEvent(new Event('change', { bubbles: true }));
    }, layer);
    await page.waitForFunction(
      () => { const hud = document.getElementById('atlas-observation-hud'); return hud && !hud.hidden && hud.getBoundingClientRect().width > 0; },
      null,
      { timeout: 30000 },
    );
    const size = () => page.locator(controls.header).evaluate(el => parseFloat(getComputedStyle(el).fontSize));
    const normalSize = await size();
    await page.addStyleTag({ content: 'html, body { -webkit-text-size-adjust: 200% !important; text-size-adjust: 200% !important; }' });
    await page.waitForFunction(() => document.fonts.status === 'loaded');
    assert.ok(await size() >= normalSize * 1.9, 'the mobile browser applied enlarged text');
    const reflow = await page.evaluate(measure, controls);
    assert.deepEqual(reflow, { width: phone.width, scrollWidth: phone.width, clipped: [], overlap: false, navigationOverlap: false }, 'enlarged atlas retains every edge action');
    for (const selector of Object.values(controls)) {
      const summary = page.locator(selector).first();
      const inMenu = selector === controls.watch && !(await summary.isVisible());
      if (inMenu) await page.locator(controls.header).tap({ timeout: 10000 });
      await summary.tap({ timeout: 20000 });
      assert.ok(await summary.evaluate(el => el.parentElement.open), `${selector} opens at 200% text`);
      if (selector === controls.evidence) {
        const trigger = await summary.boundingBox();
        const panel = await page.locator('.atlas-lens-popup').boundingBox();
        const aroundHere = await page.locator('.atlas-observation-hud').boundingBox();
        assert.ok(trigger && panel && panel.y >= trigger.y + trigger.height, 'open evidence leaves its own close control clear');
        // The panel sits left, the card right: they must not intersect as
        // rectangles (2px slack allows hairline adjacency).
        const intersects = (a, b) =>
          Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x) > 2
          && Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y) > 2;
        // The card must be on screen for the overlap check to mean anything.
        // This assert IS the vacuity guard, and the card is now really there:
        // the layer was chosen through the page's own control above. If it ever
        // stops appearing, this fails, and that is the honest outcome.
        assert.ok(aroundHere && aroundHere.width > 0, 'the Around Here card is visible at 200% text');
        assert.ok(!intersects(panel, aroundHere), 'open evidence panel must not overlap the Around Here card');
        // Falsifier: drop the card's width cap (the pre-fix geometry) and the
        // same measurement must detect the overlap.
        const uncapped = await page.addStyleTag({ content: 'body:has(#atlas-lens-evidence[open]) .atlas-observation-hud { max-width:min(300px, 45%) !important; }' });
        const wide = await page.locator('.atlas-observation-hud').boundingBox();
        const widePanel = await page.locator('.atlas-lens-popup').boundingBox();
        assert.ok(wide && widePanel && intersects(widePanel, wide),
          'the falsifier must reproduce the original card/panel overlap');
        await uncapped.evaluate(style => style.remove());
        // The header is one row now, so grow it here: the condition the live
        // positioning exists for is a taller header pushing the strip down.
        const grown = await page.addStyleTag({ content: 'body.atlas-workbench .atlas-header { min-height:120px !important; }' });
        await page.waitForFunction(([t, panelSelector]) => document.querySelector(panelSelector).getBoundingClientRect().y
          >= document.querySelector(t).getBoundingClientRect().bottom, [controls.evidence, '.atlas-lens-popup'], { timeout: 5000 })
          .catch(() => assert.fail('the evidence panel must follow a trigger pushed down by a taller header'));
        const movedTrigger = await summary.boundingBox();
        const oldOffset = await page.addStyleTag({ content: 'body.atlas-workbench .atlas-lens-popup { top:calc(var(--atlas-header-row) + var(--atlas-lenses-row) + 56px) !important; }' });
        const covered = await page.locator('.atlas-lens-popup').boundingBox();
        assert.ok(covered && covered.y < movedTrigger.y + movedTrigger.height, 'the original offset must overlap a trigger pushed down by a taller header');
        await grown.evaluate(style => style.remove());
        await oldOffset.evaluate(style => style.remove());
      }
      if (selector === controls.header) {
        const menu = await page.locator('#atlas-menu > .atlas-menu-body').boundingBox();
        assert.ok(menu && menu.x >= 0 && menu.x + menu.width <= phone.width, 'open Controls panel fits the viewport');
      }
      if (selector === controls.quick) {
        assert.equal((await page.evaluate(measure, controls)).navigationOverlap, false, 'open Quick jump leaves map navigation clear');
      }
      if (selector === controls.layers) {
        assert.equal((await page.evaluate(measure, controls)).overlap, false, 'open Layers leaves the City watch summary clear');
        await page.locator('.atlas-layers button[data-layer-toggle="waterways-line"]').tap({ trial: true, timeout: 10000 });
      }
      await summary.tap({ timeout: 10000 });
      assert.equal(await summary.evaluate(el => el.parentElement.open), false, `${selector} closes at 200% text`);
      if (inMenu) await page.locator(controls.header).tap({ timeout: 10000 });
    }

    // At 390px the city watch is inside the closed menu, so the Layers overlap
    // can only be judged where the watch is on the map. Widen and judge it there.
    await page.setViewportSize({ width: 600, height: 900 });
    await page.waitForFunction(selector => document.querySelector(selector).checkVisibility(), controls.watch, { timeout: 5000 });
    await page.locator(controls.layers).tap({ timeout: 10000 });
    assert.equal((await page.evaluate(measure, controls)).overlap, false, 'open Layers leaves the City watch summary clear');
    const wideLayers = await page.addStyleTag({ content: '.atlas-layers > details[open] { width:580px !important; height:200px !important; } .atlas-layers summary { width:580px !important; height:200px !important; }' });
    assert.equal((await page.evaluate(measure, controls)).overlap, true, 'the overlap check sees a Layers control over the City watch');
    await wideLayers.evaluate(style => style.remove());
    await page.setViewportSize(phone);

    // Instrument check only: the compact header cannot overflow by itself, so
    // this proves measure() reports a row wider than the phone, nothing more.
    await page.addStyleTag({ content: `
      body.atlas-workbench .atlas-page { grid-template-columns: auto !important; }
      body.atlas-workbench .atlas-header-nav { max-width: none !important; min-width: 600px !important; }
    ` });
    const broken = await page.evaluate(measure, controls);
    assert.ok(broken.scrollWidth > phone.width || broken.clipped.length,
      `an over-wide header row must be detected: ${JSON.stringify(broken)}`);
  } finally {
    await context.close();
  }
}
