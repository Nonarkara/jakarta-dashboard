#!/usr/bin/env node
// Rendered geometry audit for the atlas, at real phone sizes.
//
//   node scripts/geometry-audit.mjs [url] [outDir]
//
// Exit 0 = every check passed. 1 = a defect. 2 = a panel did not populate (an
// upstream outage or rate limit), so nothing was proved; that is never a pass.
// 3 = Playwright is not available.
//
// Why it exists: the type checker, the 38-check rendered audit, the spatial gate
// and 37 API smokes all passed while, on a 390px phone, the lens panel sat on top
// of the card that names a layer's source (every lens), the air panel covered the
// wind compass its own CSS says it must never cover, "Layers +" lost its "+"
// under "City watch" at 360px, one 8px nudge put "Data & sources" on its
// neighbour, and the whole page was wider than a 360px screen. Each was visible
// in one screenshot; nothing rendered the phone.
//
// What it proves: overlapping blocks, row alignment, sideways overflow, touch size on
// the map controls and lens-panel controls, and the MSH checks (a box bigger than its
// own text; fixed chrome over budget), measured on rendered pixels.
// What it does not: whether anything looks good, or whether a surface that could fit
// one screen does; those need a person with the screenshots it leaves.
//
// Owner's rulings, not checked as touch failures (compact chrome, "labels carry the
// action", MSH): the masthead, the lens strip, and the Layers / Quick jump / Around
// here / City watch / Research / Data & sources buttons stay at 22-30px. Lens-panel
// controls are label-plus-padding at 32px on touch; map zoom/rotate are real 44px.
// What IS checked against them is the opposite failure: a box more than 2.5x the
// height of its own text, and fixed bars over 15% of a phone's height.
//
// Uses the repository's Playwright client and an installed Chrome browser.
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import {panelReadiness} from './panel-readiness.mjs';
import {FLOW_DEADLINE_MS, POLDER_DEADLINE_MS, gotoLive, readFlow, readPolderBudget} from './live-audit-ready.mjs';
import {findChrome, loadChromium} from './playwright-module.mjs';

const url = (process.argv[2] ?? 'https://jakarta.nonarkara.org').replace(/\/$/, '');
const outDir = process.argv[3] ?? 'docs/geometry';
mkdirSync(outDir, { recursive: true });

const chromium = await loadChromium();

// 390 and 375 are the common iPhones, 360 the most common Android, 320 the
// smallest anyone still carries; 1440 is the desktop the chrome was drawn at.
const VIEWPORTS = [[320, 568], [360, 640], [375, 667], [390, 844], [768, 900], [1024, 900], [1440, 900]];
const LANGUAGES = ['id', 'en'];
// Every lens is swept, not a selection of them. The traffic lens carries 41
// panel controls and the flood-monitoring lens opens its panel too; both were
// missing from this list, so the MSH rules below were never applied to the
// lens with the most controls in it.
const LENSES = ['city', 'air', 'rain', 'haze', 'green', 'waterways', 'exposure', 'arrival', 'confidence', 'traffic', 'coverage', 'radar', 'cloud', 'water', 'night', 'recurring'];
const IMAGERY = new Set(['radar', 'cloud', 'water', 'night', 'recurring']);
const FLOWS = { air: 'wind10', rain: 'syn850', haze: 'haze850' };
const failures = [], unverified = [];
const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_EXEC || findChrome(), headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });

// A network-bound signal gets the product's own deadline, then one retry of
// the control that asks again. The second result is the one the assertion
// uses. A deadline or a terminal answer is never turned into a pass.
async function waitForSignal(page, read, arg, timeout) {
  try {
    return await page.waitForFunction(read, arg, { timeout }).then(handle => handle.jsonValue());
  } catch {
    return 'timeout';
  }
}
async function clickLensButton(page, labels) {
  return page.evaluate(names => {
    const button = [...document.querySelectorAll('#atlas-lens-body button')].find(candidate => names.includes((candidate.textContent || '').trim()));
    if (!button) return false;
    button.click();
    return true;
  }, labels);
}

async function waitForFlow(page, flow) {
  const timeout = FLOW_DEADLINE_MS[flow];
  let phase = await waitForSignal(page, readFlow, flow, timeout);
  if (phase === 'ready') return true;
  const clicked = await clickLensButton(page, ['Refresh evidence', 'Perbarui bukti', 'Retry pressure model', 'Coba lagi model tekanan']);
  if (!clicked) return false;
  console.log(`  retry flow ${flow}: ${phase}`);
  // The retry paints its loading copy synchronously. Wait until that copy
  // replaces the previous terminal answer, then apply the same deadline.
  await page.waitForFunction(expected => {
    const text = document.querySelector('#atlas-lens-body')?.innerText || '';
    return document.querySelector('.flow-canvas')?.dataset.flow === expected
      || /Loading the wind model|Memuat model angin|Loading the pressure model|Memuat model tekanan/i.test(text);
  }, flow, { timeout: 5000 }).catch(() => {});
  phase = await waitForSignal(page, readFlow, flow, timeout);
  return phase === 'ready';
}

async function waitForPolder(page) {
  let phase = await waitForSignal(page, readPolderBudget, null, POLDER_DEADLINE_MS);
  if (phase === 'ready') return phase;
  const clicked = await clickLensButton(page, ['Refresh rain', 'Perbarui hujan', 'Retry context', 'Coba lagi konteks']);
  if (!clicked) return phase;
  console.log(`  retry polder budget: ${phase}`);
  await page.waitForFunction(() => {
    if (document.querySelector('.budget-total')) return true;
    const host = document.querySelector('.polder-budget');
    if (host?.getAttribute('aria-busy') === 'true') return true;
    return /Joining boundary|Menggabungkan batas|Loading current hourly rain|Memuat hujan per jam/i.test(host?.innerText || '');
  }, null, { timeout: 5000 }).catch(() => {});
  return waitForSignal(page, readPolderBudget, null, POLDER_DEADLINE_MS);
}

for (const [W, H, lang] of VIEWPORTS.flatMap(size => LANGUAGES.map(language => [...size, language]))) {
  const phone = W <= 700;
  const ctx = await browser.newContext({ viewport: { width: W, height: H }, hasTouch: phone, isMobile: phone, deviceScaleFactor: 2 });
  const page = await ctx.newPage();
  for (const lens of LENSES) {
    const tag = `${W}x${H} ${lang} ${lens}`;
    const arrival = [];
    await gotoLive(page, `${url}/atlas?lens=${lens}&lang=${lang}`, { waitUntil: 'load', timeout: 60000 });
    // What the reader gets from the link. The app opens the evidence for the
    // lenses whose product is a number, so the water lens must arrive with its
    // panel already open on a desktop screen. It used to arrive folded shut —
    // and this audit force-opened the panel on the next line, so it never saw
    // the state a reader was given, and "5 viewports x 6 lenses" could not
    // have failed about it. On a phone the panel is folded by design: it is a
    // disclosure the reader taps, and the tap is the only state there is, so
    // the line below measures that state and no other.
    // Every lens but city carries its product in that panel, so all of them
    // are held to it, not only the one that was caught.
    if (lens !== 'city' && !IMAGERY.has(lens) && !phone) {
      const arrived = await page.waitForFunction(() => document.querySelector('#atlas-lens-evidence')?.open === true, null, { timeout: 25000 }).then(() => true, () => false);
      if (!arrived) arrival.push('the deep link landed with its evidence folded shut');
    }
    await page.evaluate(() => { const d = document.querySelector('#atlas-lens-evidence'); if (d && !d.open) d.querySelector('summary')?.click(); });
    // A panel that never filled proves nothing. Wait for it, and for the flow.
    // The city lens is a sentence; the others carry data and are much longer.
    const filled = await page.waitForFunction(min => (document.querySelector('#atlas-lens-body')?.innerText || '').length > min, lens === 'city' || IMAGERY.has(lens) ? 40 : 160, { timeout: 25000 }).then(() => true, () => false);
    // A character count is not a finished panel. The traffic panel fills in
    // stages — the camera catalogue, then the toll catalogue — and a
    // threshold measures it at its first paragraph, which is why a lens with
    // 33 controls in it was never really measured. Wait for the panel to stop
    // changing.
    const settled = await page.evaluate(panelReadiness,{expand:false});
    const flow = FLOWS[lens];
    // The haze fetch is allowed 50s, and the panel's other evidence can go
    // quiet before that fetch paints a flow. Waiting 25s after the quiet
    // panel marked a live field unverified on 13 December 2026 (1440×900 en,
    // run 49084531998) while the same wind field had already drawn at 1440 id.
    const flowing = !flow || await waitForFlow(page, flow);
    // panelReadiness gives up at 45s, five seconds before the haze fetch's
    // own abort. If the flow arrives after that, settle again on the panel
    // the reader actually got. A flow that never starts does not get this
    // second chance counted as ready.
    const arrivalSettled = flow && flowing && !settled.ready ? await page.evaluate(panelReadiness,{expand:false}) : settled;
    const mapReady = await page.waitForFunction(() => {
      const canvas = document.querySelector('#atlas-map canvas');
      return canvas?.checkVisibility() && canvas.width > 0
        && document.querySelector('#atlas-map-loading')?.checkVisibility() === false;
    }, null, { timeout: 20000 }).then(() => true, () => false);
    if (!mapReady) unverified.push(`${tag}: the atlas canvas did not finish loading`);
    // Waterways is audited with the polder budget open: that is where the panel widens
    // and where the answer used to sit two screens down on a small phone.
    let budget = lens !== 'waterways';
    if (!budget) {
      await page.evaluate(() => { for (const s of document.querySelectorAll('#atlas-lens-body summary')) if (/polder water budget|neraca air polder/i.test(s.textContent) && !s.parentElement.open) s.click(); });
      // 13 December 2026, 768×900 id (run 49084531998): the section had already
      // stopped on "Neraca hujan tidak tersedia" while 768×900 en, minutes
      // later, computed a budget from the same live feed. One refresh asks
      // again. The total still has to appear; a second terminal answer stays
      // unverified. The old 600ms sleep sat after a fixed 25s wait, which is
      // shorter than the product's own 15s context join plus 20s rain abort.
      const phase = await waitForPolder(page);
      budget = phase === 'ready';
      if (!budget) unverified.push(`${tag}: polder budget did not compute`);
    }
    if (!filled || !flowing || !arrivalSettled.ready) unverified.push(`${tag}: ${!filled ? 'panel did not populate' : !arrivalSettled.ready ? 'panel sources did not settle: '+JSON.stringify(arrivalSettled) : `flow "${flow}" did not start`}`);

    const r = await page.evaluate(({ phone }) => {
      const vis = e => e.getBoundingClientRect().width > 0 && e.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true, contentVisibilityAuto: true });
      const name = e => (e.id || e.getAttribute('aria-label') || e.textContent || e.className).toString().trim().replace(/\s+/g, ' ').slice(0, 30);
      const out = { overlap: [], small: [], wide: [], edges: [], big: [] };
      const vv = visualViewport.width;
      // The page must be exactly as wide as the screen: not 362px on a 360px phone.
      if (document.documentElement.scrollWidth > vv + 1) out.wide.push(`page is ${document.documentElement.scrollWidth}px on a ${Math.round(vv)}px screen`);
      if (innerWidth > vv + 1) out.wide.push(`layout viewport ${innerWidth}px is wider than the ${Math.round(vv)}px screen`);
      const blocks = [...document.querySelectorAll('body *')].filter(e => {
        if (!vis(e) || e.closest('.maplibregl-canvas-container,.maplibregl-marker,.flow-canvas') || e.matches('canvas,.maplibregl-map,.maplibregl-control-container')) return false;
        const tool = e.matches('.atlas-page-tools summary,.atlas-page-tools a,.atlas-layers > details > summary,.atlas-layers > summary,.atlas-quick summary');
        const cs = getComputedStyle(e), b = e.getBoundingClientRect();
        if (!tool && !/absolute|fixed/.test(cs.position)) return false;
        if (e.matches('[class*=maplibregl-ctrl-]:not(.maplibregl-ctrl-group):not(.maplibregl-ctrl-attrib)') || cs.pointerEvents === 'none') return false;
        return (tool || b.width * b.height > 1500) && b.width < innerWidth * 0.995;
      });
      const leaves = blocks.filter(e => !blocks.some(o => o !== e && e.contains(o)));
      for (let i = 0; i < leaves.length; i++) for (let j = i + 1; j < leaves.length; j++) {
        const a = leaves[i], c = leaves[j]; if (a.contains(c) || c.contains(a)) continue;
        const ra = a.getBoundingClientRect(), rc = c.getBoundingClientRect();
        const ox = Math.min(ra.right, rc.right) - Math.max(ra.left, rc.left), oy = Math.min(ra.bottom, rc.bottom) - Math.max(ra.top, rc.top);
        if (ox > 2 && oy > 2) out.overlap.push(`${name(a)} x ${name(c)} (${Math.round(ox)}x${Math.round(oy)}px)`);
      }
      // Buttons on one row share their top and bottom edges (the planar-alignment law).
      // "Data & sources" hung 8px below its neighbours for months because a leftover
      // `top:8px` still nudged it after it stopped being absolutely placed.
      const row = [...document.querySelectorAll('.atlas-page-tools summary, .atlas-page-tools a')].filter(vis).map(e => [e, e.getBoundingClientRect()]);
      for (let i = 0; i < row.length; i++) for (let j = i + 1; j < row.length; j++) {
        const [a, ra] = row[i], [c, rc] = row[j];
        if (Math.min(ra.bottom, rc.bottom) - Math.max(ra.top, rc.top) < 0.5 * Math.min(ra.height, rc.height)) continue; // different rows
        if (Math.abs(ra.top - rc.top) > 1.5 || Math.abs(ra.bottom - rc.bottom) > 1.5) out.edges.push(`${name(a)} (${Math.round(ra.top)}..${Math.round(ra.bottom)}) vs ${name(c)} (${Math.round(rc.top)}..${Math.round(rc.bottom)})`);
      }
      if (phone) for (const e of document.querySelectorAll('.maplibregl-ctrl-group button')) {
        if (!vis(e)) continue;
        const b = e.getBoundingClientRect(); // icon controls on the map's edge: real 44px
        if (b.width < 43.5 || b.height < 43.5) out.small.push(`${name(e)} ${Math.round(b.width)}x${Math.round(b.height)}`);
      }
      // MSH: a box is its label plus padding. Too small is a touch failure (32px on a
      // phone, 24px anywhere); too big is spatial hallucination: more than 2.5x the
      // height of its own text (a 44px slab round a 16px line is 2.75x).
      for (const e of document.querySelectorAll('#atlas-lens-body button, #atlas-lens-body summary, .atlas-observation-hud summary, .atlas-observation-hud a, .atlas-page-tools summary, .atlas-page-tools a, .atlas-layers summary, .atlas-quick summary')) {
        if (!vis(e) || e.closest('.maplibregl-ctrl-attrib')) continue;
        const b = e.getBoundingClientRect(), r = document.createRange(); r.selectNodeContents(e);
        const t = r.getBoundingClientRect(); if (!t.height) continue;
        if (phone && e.closest('#atlas-lens-body') && b.height < 31.5) out.small.push(`${name(e)} ${Math.round(b.width)}x${Math.round(b.height)} (panel controls are 32px on touch)`);
        if (b.height > t.height * 2.5 + 1 && b.height > 40) out.big.push(`${name(e)} is ${Math.round(b.height)}px tall round a ${Math.round(t.height)}px line (${(b.height / t.height).toFixed(1)}x)`);
      }
      // MSH chrome budget: the two fixed bars together stay a small share of a phone's height.
      // MSH, the first screen carries the answer: the polder budget's result must be fully
      // visible in the panel before anyone scrolls (it was 742px down a 430px panel at 360x640).
      const answer = document.querySelector('.budget-total'), pop = document.querySelector('.atlas-lens-popup');
      if (answer && pop && vis(answer)) { pop.scrollTop = 0; const ab = answer.getBoundingClientRect(), pb = pop.getBoundingClientRect(); if (ab.bottom > pb.bottom + 1) out.big.push(`the polder budget's answer starts ${Math.round(ab.top - pb.top)}px down a ${Math.round(pb.height)}px panel (below the first screen)`); }
      if (phone) { let h = 0; for (const q of ['.atlas-header', '.atlas-lenses']) { const e = document.querySelector(q); if (e && vis(e)) h += e.getBoundingClientRect().height; } if (h > innerHeight * 0.15) out.big.push(`fixed bars take ${Math.round(h)}px of ${innerHeight}px (${Math.round(h / innerHeight * 100)}%, budget 15%)`); }
      return out;
    }, { phone });
    // The controls, measured again with every disclosure open.
    //
    // A control inside a collapsed <details> is not on screen, so it is not
    // measured, so it is not ruled on. The traffic panel keeps three action
    // buttons in collapsed sections — two of them 44px slabs round a 16px
    // line — and the sweep passed that lens because a collapsed section's
    // contents are not on screen to measure. Opening every disclosure is the
    // state a reader who wants the controls is in.
    //
    // Only the control rules are re-run. The layout rules stay on the arrival
    // state: a fully expanded panel is not the state the reader arrives in,
    // and the panel's own first screen is a separate question with its own
    // answer (the polder budget's).
    const expanded = await page.evaluate(panelReadiness,{expand:true});
    if(!expanded.ready)unverified.push(`${tag}: expanded controls not ready: ${JSON.stringify(expanded)}`);
    const opened = await page.evaluate(({ phone }) => {
      const vis = e => e.getBoundingClientRect().width > 0 && e.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true, contentVisibilityAuto: true });
      const name = e => (e.id || e.getAttribute('aria-label') || e.textContent || e.className).toString().trim().replace(/\s+/g, ' ').slice(0, 30);
      const big = [], small = [];
      for (const e of document.querySelectorAll('#atlas-lens-body button, #atlas-lens-body summary, .atlas-observation-hud summary, .atlas-observation-hud a, .atlas-page-tools summary, .atlas-page-tools a, .atlas-layers summary, .atlas-quick summary')) {
        if (!vis(e) || e.closest('.maplibregl-ctrl-attrib')) continue;
        const b = e.getBoundingClientRect(), r = document.createRange(); r.selectNodeContents(e);
        const t = r.getBoundingClientRect(); if (!t.height) continue;
        if (phone && e.closest('#atlas-lens-body') && b.height < 31.5) small.push(`${name(e)} ${Math.round(b.width)}x${Math.round(b.height)} (panel controls are 32px on touch)`);
        if (b.height > t.height * 2.5 + 1 && b.height > 40) big.push(`${name(e)} is ${Math.round(b.height)}px tall round a ${Math.round(t.height)}px line (${(b.height / t.height).toFixed(1)}x)`);
      }
      return { big, small };
    }, { phone });
    const found = [...r.wide.map(x => `sideways overflow: ${x}`), ...r.overlap.map(x => `overlap: ${x}`), ...r.edges.map(x => `edges do not meet on one row: ${x}`), ...r.big.map(x => `MSH, box bigger than its content: ${x}`), ...opened.big.map(x => `MSH, box bigger than its content (behind a disclosure): ${x}`), ...[...new Set(r.small)].slice(0, 8).map(x => `touch target under 44px: ${x}`), ...[...new Set(opened.small)].slice(0, 8).map(x => `touch target under 44px (behind a disclosure): ${x}`), ...arrival.map(x => `first screen: ${x}`)];
    for (const f of found) { failures.push(`${tag}: ${f}`); console.log(`  FAIL ${tag}: ${f}`); }
    await page.screenshot({ path: join(outDir, `${W}x${H}-${lang}-${lens}.png`) });
  }
  console.log(`  ${W}x${H} ${lang} done`);
  await ctx.close();
}
await browser.close();

for (const u of unverified) console.log(`  UNVERIFIED ${u}`);
if (failures.length) { console.log(`\nGEOMETRY AUDIT FAILED: ${failures.length} problem${failures.length === 1 ? '' : 's'} on ${url}`); process.exit(1); }
if (unverified.length) { console.log(`\nGEOMETRY AUDIT UNVERIFIED: ${unverified.length} panel${unverified.length === 1 ? '' : 's'} had no data, so nothing was proved`); process.exit(2); }
console.log(`\nGEOMETRY AUDIT PASS: ${url} · ${VIEWPORTS.length} viewports x ${LANGUAGES.length} languages x ${LENSES.length} lenses, no overlap, no sideways overflow, touch targets held`);
