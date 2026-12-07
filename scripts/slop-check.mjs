// slop-check — the field guide's runtime checker, adapted to this repository.
//
// It is NOT the guide's Appendix A. Appendix A is a reference build its own
// document says was never executed, and four of its assumptions are wrong here:
//
//   1. `waitUntil: 'networkidle'` never fires on a page carrying the 3D atlas.
//   2. It launches Chromium directly instead of through playwright-module.mjs,
//      the one resolver, so a sibling checkout can be picked up by accident.
//   3. Its `opaque()` heuristic counts laid-out-but-unpainted boxes — a closed
//      <details> drawer reports display:grid and a rect. This uses
//      checkVisibility().
//   4. `elementsFromPoint` is opaque to iframes, and this product's dashboard
//      embeds its map in `iframe#city-map`. A hit-test that cannot enter the
//      frame measures the wrong surface, so map share on that route is reported
//      UNVERIFIED rather than guessed.
//
// It also deliberately does NOT measure what already has a gate: chrome cost
// belongs to chrome-census.mjs, and HTTP 4xx belongs to the smokes. A second
// implementation of a rule that already has a gate is how the census went
// missing from CI.
//
// Severity follows docs/design/SLOP-ADOPTION.md §7: S0 geometry is automatic,
// everything else is a declared budget and a prompt to investigate. This exits
// non-zero on S0 only. gate-local.sh is the one definition of green; this is
// one of its steps, never a parallel gate.
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const BUILD = path.join(ROOT, 'out', 'route-site');
const OUT = path.join(ROOT, 'out', 'slop');

const argv = process.argv.slice(2);
const ONLY = argv.find((a) => a.startsWith('--route='))?.slice('--route='.length);
const SHOTS = argv.includes('--shots');
const FIXTURE = argv.includes('--fixture');
const FIXTURE_DIR = argv.find((a) => a.startsWith('--fixture-dir='))?.slice('--fixture-dir='.length);
const QUICK = argv.includes('--quick');

// The routes that SHIP. /atlas-open is deliberately absent: build-route-site.mjs
// builds it as a measurement variant for the chrome census, injecting a drawer
// opener into the atlas, and it is not a page a reader can reach. Measuring it
// for occlusion produced 24 S0 that no user could ever meet — a gate must not
// fail on a page that does not exist.
const ROUTES = ['/', '/atlas', '/research'];

// A route whose map lives in the same document can be sampled for visible map
// share. A route whose map is an iframe cannot — see IF-01/IF-02.
const MAP_ROUTES = { '/atlas': '#atlas-map' };

const VIEWPORTS = QUICK ? [[390, 844], [1440, 900]] : [[320, 568], [390, 844], [768, 1024], [1024, 768], [1440, 900]];

const chromium = await (await import('./playwright-module.mjs')).loadChromium();
const { findChrome } = await import('./playwright-module.mjs');
const CHROME = findChrome();

/**
 * Everything below runs inside the page. It returns findings and advisory
 * lines; it never decides a verdict.
 */
const MEASURE = (opts) => {
  const doc = document.documentElement;
  const vw = doc.clientWidth;
  const vh = window.innerHeight;
  const F = [];
  const A = [];
  const U = [];

  const sel = (el) => {
    if (!el || el === document.body) return 'body';
    let s = el.tagName.toLowerCase();
    if (el.id) return s + '#' + el.id;
    if (typeof el.className === 'string' && el.className) {
      s += '.' + el.className.trim().split(/\s+/).slice(0, 3).join('.');
    }
    const p = el.parentElement;
    if (p && p !== document.body) {
      const i = [...p.children].indexOf(el) + 1;
      s = p.tagName.toLowerCase() + '>' + s + ':nth-child(' + i + ')';
    }
    return s;
  };

  // The lesson the guide's `opaque()` misses: a closed <details> drawer reports
  // display:grid and a rect. Laid out is not painted.
  const painted = (el) => {
    try {
      return el.checkVisibility({
        contentVisibilityAuto: true,
        opacityProperty: true,
        visibilityProperty: true,
      });
    } catch {
      return true;
    }
  };

  const bgAlpha = (el) => {
    const bg = getComputedStyle(el).backgroundColor;
    const m = bg.match(/rgba?\(([^)]+)\)/);
    if (!m) return bg === 'transparent' ? 0 : 1;
    const parts = m[1].split(',');
    return parts[3] === undefined ? 1 : parseFloat(parts[3]);
  };

  // O19 asks for the first node that is "visually opaque". Appendix A decides
  // that with `(el.textContent || '').trim().length > 0`, which is true for ANY
  // ancestor that has text anywhere inside it — so `main` decides every point on
  // the page, and a 60vh void inside it can never be found. The fixture caught
  // this too.
  //
  // Text has to be judged where it is painted: precompute every text node's
  // rects once, then ask whether a rect actually covers the point.
  const textRects = [];
  {
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    let node;
    while ((node = walker.nextNode())) {
      if (!node.textContent.trim()) continue;
      const owner = node.parentElement;
      if (!owner || !painted(owner)) continue;
      const range = document.createRange();
      range.selectNodeContents(node);
      for (const q of range.getClientRects()) {
        if (q.width > 0 && q.height > 0) textRects.push({ left: q.left, right: q.right, top: q.top, bottom: q.bottom, owner });
      }
    }
  }

  // The element that decides what a point shows. body and html are the page
  // surface, not a decider: a page background is not occupancy.
  const decidedAt = (x, y) => {
    for (const el of document.elementsFromPoint(x, y)) {
      if (el === document.body || el === doc) break;
      if (!painted(el)) continue;
      if (/^(IMG|CANVAS|VIDEO|SVG)$/.test(el.tagName)) return el;
      if (bgAlpha(el) >= 0.5) return el;
    }
    return textRects.find((q) => x >= q.left && x <= q.right && y >= q.top && y <= q.bottom)?.owner || null;
  };

  const clipAncestor = (el) => {
    let p = el.parentElement;
    while (p) {
      if (/(hidden|clip|auto|scroll)/.test(getComputedStyle(p).overflowX)) return p;
      p = p.parentElement;
    }
    return null;
  };

  // §18.2 as written is vacuous, and the fixture caught it. The guide says a
  // point passes if the hit stack "contains el, a descendant, or an ancestor of
  // el". elementsFromPoint ALWAYS returns body and html, and body contains every
  // control — so `stack.some(n => n.contains(el))` is true for every point on
  // every page, and the occlusion check can never fail. Appendix A carries the
  // same line, and the same vacuity reaches the O16 tap probe: a 16px button
  // whose 21px probes land on bare page background would report a 44px hit
  // area.
  //
  // The intent is preserved by asking about the topmost element only, and by
  // refusing to count the page itself: a transparent padded wrapper landing on
  // top is still the control's hit area; body and html are not.
  const hits = (el, x, y) => {
    if (x < 0 || y < 0 || x > vw || y > vh) return true; // off-viewport probes do not count
    const top = document.elementsFromPoint(x, y)[0];
    if (!top) return false;
    if (top === el || el.contains(top)) return true;
    if (top === document.body || top === doc) return false;
    return top.contains(el);
  };

  // ── SP-01 horizontal bleed, with the offenders named ──────────────────────
  const overflowX = doc.scrollWidth - vw;
  if (overflowX > 2) {
    const offenders = [];
    for (const el of document.querySelectorAll('body *')) {
      const b = el.getBoundingClientRect();
      if (b.width > 0 && (b.right > vw + 1 || b.left < -1)) {
        // A fixed-position offender escapes a body clip, so it is never skipped.
        const fixed = getComputedStyle(el).position === 'fixed';
        if (!clipAncestor(el) || fixed) {
          offenders.push({ sel: sel(el), right: Math.round(b.right), fixed });
        }
      }
    }
    F.push({
      pattern: 'SP-01', severity: 'S0', selector: 'html',
      evidence: { overflowX, offenders: offenders.slice(0, 12) },
      fix: 'RB-01: repair the offender at source; a body clip is a guard, never the fix',
    });
  }

  // ── SP-12 text spilling out of its own box ───────────────────────────────
  for (const el of document.querySelectorAll('p,h1,h2,h3,li,td,button,a,span,label,strong')) {
    if (el.children.length || !(el.textContent || '').trim()) continue;
    if (!painted(el)) continue;
    const range = document.createRange();
    range.selectNodeContents(el);
    const rects = [...range.getClientRects()].filter((q) => q.width > 0 && q.height > 0);
    if (!rects.length) continue;
    let L = 1e9, R = -1e9, T = 1e9, B = -1e9;
    for (const q of rects) { L = Math.min(L, q.left); R = Math.max(R, q.right); T = Math.min(T, q.top); B = Math.max(B, q.bottom); }
    const b = el.getBoundingClientRect();
    const cs = getComputedStyle(el);
    const spillRight = Math.round(R - (b.right - parseFloat(cs.paddingRight)));
    const spillBottom = Math.round(B - (b.bottom - parseFloat(cs.paddingBottom)));
    if (spillRight > 2 || spillBottom > 2) {
      F.push({
        pattern: 'SP-12', severity: 'S1', selector: sel(el),
        evidence: { spillRight, spillBottom, text: el.textContent.trim().slice(0, 40) },
        fix: 'overflow-wrap:anywhere on user text; never a fixed height on text',
      });
    }
  }

  // A control inside a scroll container is only visible where the container
  // shows it. §18.2 says to skip points outside the clip ancestors' rects; the
  // first run omitted that and reported every link in a scrolled panel as
  // "covered by the map canvas".
  const clipRects = (el) => {
    const rects = [];
    let p = el.parentElement;
    while (p) {
      const o = getComputedStyle(p);
      if (/(hidden|clip|auto|scroll)/.test(o.overflowX + o.overflowY)) rects.push(p.getBoundingClientRect());
      p = p.parentElement;
    }
    return rects;
  };
  const inClip = (rects, x, y) => rects.every((r) => x >= r.left && x <= r.right && y >= r.top && y <= r.bottom);

  // ── SP-04 / SP-13 occlusion, and AX-02 effective tap (O16) ────────────────
  const controls = [...document.querySelectorAll('a,button,[role="button"],input,select,textarea,summary')];
  for (const el of controls) {
    const b = el.getBoundingClientRect();
    if (b.width <= 0 || b.height <= 0 || b.bottom < 0 || b.top > vh) continue;
    if (!painted(el)) continue;
    const clips = clipRects(el);
    const cx = b.left + b.width / 2;
    const cy = b.top + b.height / 2;
    const inset = 3;
    const points = [
      [cx, cy],
      [b.left + inset, b.top + inset],
      [b.right - inset, b.top + inset],
      [b.left + inset, b.bottom - inset],
      [b.right - inset, b.bottom - inset],
    ].filter(([x, y]) => x >= 0 && y >= 0 && x <= vw && y <= vh && inClip(clips, x, y));
    if (!points.length) continue; // entirely clipped away: not on this screen
    const blocked = points.filter(([x, y]) => !hits(el, x, y));
    if (blocked.length) {
      const top = document.elementsFromPoint(blocked[0][0], blocked[0][1])[0];
      F.push({
        pattern: 'SP-13', severity: 'S0', selector: sel(el),
        evidence: { blockedPoints: blocked.length, of: points.length, coveredBy: sel(top) },
        fix: 'RB-02: reserve space for the layer, or give decoration pointer-events:none',
      });
      continue;
    }
    // O16: the hit area may exceed the visual box. Probe 21px out in four
    // directions; if all four land on the control, the tap area is >=44px even
    // when the painted box is smaller.
    //
    // AX-02 exempts inline text links (WCAG 2.5.8): a link inside a sentence is
    // not a touch target, and forcing it to 44px would break the prose it sits
    // in. Occlusion is still checked above — a covered link is still covered.
    const inlineLink = el.tagName === 'A' && getComputedStyle(el).display === 'inline';
    if (inlineLink) continue;
    const probes = [[cx - 21, cy], [cx + 21, cy], [cx, cy - 21], [cx, cy + 21]];
    const hit44 = probes.every(([x, y]) => hits(el, x, y));
    const small = b.width < 24 || b.height < 24;
    if (small && !hit44) {
      F.push({
        pattern: 'AX-02', severity: 'S1', selector: sel(el),
        evidence: { w: Math.round(b.width), h: Math.round(b.height), hit44 },
        fix: 'extend the hit area invisibly (O16); the visual box may stay small',
      });
    } else if (small) {
      A.push({ pattern: 'AX-02', selector: sel(el), evidence: { w: Math.round(b.width), h: Math.round(b.height), hit44, note: 'small visual box, hit area >=44 — O16 permits this' } });
    }
  }

  // ── MSH-02 box fit, visual box only (O16/O17) ────────────────────────────
  for (const el of document.querySelectorAll('div,section,article,aside,button,a')) {
    const cs = getComputedStyle(el);
    const b = el.getBoundingClientRect();
    if (b.width < 20 || b.height < 12 || b.top > vh || b.bottom < 0) continue;
    if (!painted(el)) continue;
    const isBox = parseFloat(cs.borderTopWidth) > 0 || cs.boxShadow !== 'none' || bgAlpha(el) > 0;
    // O17: data cells, unchromed rows and map markers are not boxes.
    if (!isBox || /^(TD|TH|TR|LI)$/.test(el.tagName)) continue;
    if (el.closest('table,[role="grid"],.maplibregl-map,.leaflet-container')) continue;
    const range = document.createRange();
    range.selectNodeContents(el);
    const rects = [...range.getClientRects()].filter((q) => q.width > 0 && q.height > 0);
    if (!rects.length) continue;
    let L = 1e9, R = -1e9, T = 1e9, B = -1e9;
    for (const q of rects) { L = Math.min(L, q.left); R = Math.max(R, q.right); T = Math.min(T, q.top); B = Math.max(B, q.bottom); }
    const cw = R - L;
    const ch = B - T;
    if (cw > 0 && ch > 0 && (b.width / cw > 2 || b.height / ch > 1.6)) {
      A.push({
        pattern: 'MSH-02', selector: sel(el),
        evidence: { wRatio: +(b.width / cw).toFixed(2), hRatio: +(b.height / ch).toFixed(2), note: 'candidate — an auditor confirms grouping box vs instrument (O17)' },
      });
    }
  }

  // MSH-03 asks whether a band is EMPTY, so a cell counts as occupied if any of
  // three vertical samples finds something. One sample per 28px band is not
  // enough: text lines are ~24px with leading between them, so a single centre
  // sample lands in the gap often enough to invent a void on a page full of
  // text. (A clean fixture measured 34% void at 1440px on one sample per cell.)
  const cellOccupied = (ix, iy, cols, rows) => {
    const x = (ix + 0.5) * vw / cols;
    for (const f of [0.25, 0.5, 0.75]) {
      if (decidedAt(x, (iy + f) * vh / rows)) return true;
    }
    return false;
  };

  // ── MSH-03 void occupancy ────────────────────────────────────────────────
  {
    const rows = [];
    for (let iy = 0; iy < 32; iy++) {
      let occupied = 0;
      for (let ix = 0; ix < 48; ix++) {
        if (cellOccupied(ix, iy, 48, 32)) occupied++;
      }
      rows.push(occupied >= 48 * 0.6);
    }
    let run = 0;
    let max = 0;
    for (const o of rows) { run = o ? 0 : run + 1; max = Math.max(max, run); }
    const voidPct = Math.round((max / 32) * 100);
    if (voidPct > 33) {
      F.push({
        pattern: 'MSH-03', severity: 'S1', selector: 'first-screen',
        evidence: { voidPct, rule: '<=33' },
        fix: 'RB-03: shrink the first unnecessary expansion; a void needs a named job',
      });
    }
  }

  // ── MP-01 visible map share (O19), same-document routes only ─────────────
  if (opts.mapSelector) {
    const mapEl = document.querySelector(opts.mapSelector);
    if (mapEl) {
      let mapPoints = 0;
      let total = 0;
      for (let iy = 0; iy < 32; iy++) {
        for (let ix = 0; ix < 32; ix++) {
          const x = (ix + 0.5) * vw / 32;
          const y = (iy + 0.5) * vh / 32;
          total++;
          const decided = decidedAt(x, y);
          if (decided && (mapEl === decided || mapEl.contains(decided))) mapPoints++;
        }
      }
      const pct = Math.round((mapPoints / total) * 100);
      if (pct < 60) {
        F.push({
          pattern: 'MP-01', severity: 'S1', selector: opts.mapSelector,
          evidence: { visibleSharePct: pct, rule: '>=60', note: 'sampled by O19, not by element rect' },
          fix: 'RB-04: dock panels as instruments; slim the bars; remove any load modal',
        });
      } else {
        A.push({ pattern: 'MP-01', selector: opts.mapSelector, evidence: { visibleSharePct: pct, status: 'pass' } });
      }
    }
  } else if (opts.mapIsIframe) {
    // IF-02: a parent may not claim a pass for a child it cannot see. The
    // dashboard's map is iframe#city-map; measuring the iframe's rect would
    // report a number about the frame, not about the map.
    U.push({
      pattern: 'MP-01/IF-02', selector: 'iframe#city-map',
      reason: 'the map is inside an iframe, so this document cannot sample what the reader sees',
    });
  }

  // ── SP-03 duplication, script-aware ──────────────────────────────────────
  {
    const nodes = [...document.querySelectorAll('section,main>div')];
    const sections = nodes.map((s) => (s.innerText || '').replace(/\s+/g, ' ').trim().toLowerCase());
    const grams = (t) => { const g = new Set(); for (let i = 0; i < t.length - 2; i++) g.add(t.slice(i, i + 3)); return g; };
    const substantial = (t) => {
      const words = t.split(/\s+/).filter(Boolean).length;
      const cjk = /[\u0E00-\u0E7F\u4E00-\u9FFF]/.test(t);
      return cjk ? t.length >= 350 : words >= 180;
    };
    for (let i = 0; i < sections.length; i++) {
      for (let j = i + 1; j < sections.length; j++) {
        if (!sections[i] || !sections[j]) continue;
        // A container and its own child are not duplicates: the container's
        // innerText CONTAINS the child's, so containment is always 1.0. The
        // first run reported div#workspace against section.panel.observations —
        // a parent against its own child — as an S0 on the dashboard.
        if (nodes[i].contains(nodes[j]) || nodes[j].contains(nodes[i])) continue;
        const a = grams(sections[i]);
        const b = grams(sections[j]);
        let inter = 0;
        for (const g of a) if (b.has(g)) inter++;
        const containment = inter / Math.max(1, Math.min(a.size, b.size));
        if (containment > 0.8) {
          const both = substantial(sections[i]) && substantial(sections[j]);
          F.push({
            pattern: 'SP-03', severity: containment > 0.9 && both ? 'S0' : 'S1',
            selector: `sections[${i},${j}]`,
            evidence: { containment: +containment.toFixed(2), substantial: both, a: sel(nodes[i]), b: sel(nodes[j]) },
            fix: 'dedupe; every section answers a question no other answers',
          });
        }
      }
    }
  }

  // ── SP-14 scroll sweep ───────────────────────────────────────────────────
  {
    const previous = doc.style.scrollBehavior;
    doc.style.scrollBehavior = 'auto';
    const max = doc.scrollHeight - vh;
    let last = -1;
    let stall = 0;
    let monotonic = true;
    for (let i = 0; i < 20; i++) {
      window.scrollTo(0, Math.round((i * max) / 19));
      const y = window.scrollY;
      if (y < last - 2) monotonic = false;
      if (Math.abs(y - last) < 2 && y < max - 2) stall++;
      last = y;
    }
    window.scrollTo(0, 0);
    doc.style.scrollBehavior = previous;
    const inner = [...document.querySelectorAll('*')]
      .filter((el) => /(auto|scroll)/.test(getComputedStyle(el).overflowY) && el.getBoundingClientRect().height > vh * 0.5)
      .map(sel);
    if (!monotonic || stall > 2 || last < max - 2) {
      F.push({
        pattern: 'SP-14', severity: 'S0', selector: 'html',
        evidence: { monotonic, stall, reachedBottom: last >= max - 2 },
        fix: 'no scroll-jacking; cooperative map gestures; proximity snap',
      });
    }
    if (inner.length) A.push({ pattern: 'SP-14', selector: 'inner scrollers', evidence: { tallerThanHalfViewport: inner.slice(0, 6) } });
  }

  // ── FM-01 iOS focus zoom ─────────────────────────────────────────────────
  if (vw <= 430) {
    for (const el of document.querySelectorAll('input,select,textarea')) {
      const size = parseFloat(getComputedStyle(el).fontSize);
      if (size < 16) {
        F.push({
          pattern: 'FM-01', severity: 'S1', selector: sel(el),
          evidence: { fontSize: size, rule: '>=16' },
          fix: '>=16px on focusable fields; never mask it with maximum-scale=1',
        });
      }
    }
  }

  // ── LG-01 logo boxing ────────────────────────────────────────────────────
  {
    const logos = [...document.querySelectorAll('img,svg')].filter((el) => {
      const hint = (el.getAttribute('alt') || '') + (el.getAttribute('src') || '') + el.id + (typeof el.className === 'string' ? el.className : '');
      return /logo|brand|wordmark/i.test(hint) || el.closest('header a[href="/"]');
    });
    for (const logo of logos) {
      let p = logo;
      while (p && p !== document.body && !/^(SECTION|MAIN)$/.test(p.tagName)) {
        const cs = getComputedStyle(p);
        const border = parseFloat(cs.borderTopWidth) + parseFloat(cs.borderLeftWidth);
        const hasBg = bgAlpha(p) > 0;
        if (border > 0 || cs.outlineStyle !== 'none' || cs.boxShadow !== 'none' || (hasBg && parseFloat(cs.borderRadius) > 0)) {
          F.push({
            pattern: 'LG-01', severity: 'S1', selector: sel(p),
            evidence: { border, shadow: cs.boxShadow !== 'none', background: hasBg, radius: cs.borderRadius },
            fix: 'RB-07: the logo sits directly on the page surface; strip the chip',
          });
          break;
        }
        p = p.parentElement;
      }
    }
  }

  // ── MO-07 reduced motion, AX-06 viewport meta ────────────────────────────
  {
    let reducedMotion = false;
    for (const sheet of document.styleSheets) {
      try {
        reducedMotion ||= [...sheet.cssRules].some((r) => (r.cssText || '').includes('prefers-reduced-motion'));
      } catch { /* a cross-origin sheet cannot be read; it is not ours */ }
    }
    if (!reducedMotion) {
      F.push({ pattern: 'MO-07', severity: 'S1', selector: 'styles', evidence: { reducedMotion: false }, fix: 'a prefers-reduced-motion path' });
    }
    const meta = document.querySelector('meta[name="viewport"]');
    if (!meta) {
      F.push({ pattern: 'AX-06', severity: 'S1', selector: 'head', evidence: { viewportMeta: false }, fix: 'add a viewport meta' });
    } else if (/user-scalable=no|maximum-scale=1/.test(meta.content || '')) {
      F.push({ pattern: 'AX-06', severity: 'S1', selector: 'meta[viewport]', evidence: { content: meta.content }, fix: 'allow zoom' });
    }
  }

  // ── census: advisory only, never a gate (O2) ─────────────────────────────
  {
    const radii = new Set();
    const shadows = new Set();
    const sizes = new Set();
    let boxes = 0;
    let pills = 0;
    for (const el of document.querySelectorAll('body *')) {
      const cs = getComputedStyle(el);
      const b = el.getBoundingClientRect();
      if (b.width <= 0 || !painted(el)) continue;
      if (cs.borderRadius !== '0px') radii.add(cs.borderRadius);
      if (cs.boxShadow !== 'none') shadows.add(cs.boxShadow);
      const isBox = parseFloat(cs.borderTopWidth) > 0 || cs.boxShadow !== 'none' || bgAlpha(el) > 0;
      if (isBox && b.top < vh && !el.closest('table,[role="grid"],.maplibregl-map') && !/^(TD|TH|TR)$/.test(el.tagName)) boxes++;
      if (parseFloat(cs.borderRadius) >= b.height / 2 && b.height > 0 && b.width > b.height) pills++;
    }
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    let node;
    while ((node = walker.nextNode())) {
      if (!node.textContent.trim()) continue;
      const el = node.parentElement;
      if (el) sizes.add(Math.round(parseFloat(getComputedStyle(el).fontSize)));
    }
    A.push({
      pattern: 'CENSUS',
      evidence: { distinctRadii: radii.size, distinctShadows: shadows.size, boxes, pills, distinctTypeSizes: sizes.size, typeSizes: [...sizes].sort((a, b) => a - b).join('/') },
    });
  }

  // ── the §8 guard: say so when a surface appears that this checker cannot judge ──
  {
    const thai = /[\u0E00-\u0E7F]/;
    const cjk = /[\u4E00-\u9FFF]/;
    const text = document.body.innerText || '';
    if (thai.test(text) || cjk.test(text)) {
      U.push({
        pattern: 'TH-*/ZH-*',
        selector: 'body',
        reason: 'this surface now carries Thai or CJK text; the guide §8 rules apply and this checker does not implement them (docs/design/SLOP-ADOPTION.md §4)',
      });
    }
  }

  return {
    findings: F,
    advisory: A,
    unverified: U,
    meta: { vw, vh, overflowX, pageHeight: doc.scrollHeight, lang: doc.lang },
  };
};

async function settle(page, quick) {
  await page.waitForFunction(
    () => document.readyState !== 'loading' && !!document.querySelector('main, body'),
    undefined,
    { timeout: 30000, polling: 100 },
  );
  await page.evaluate(() => document.fonts && document.fonts.ready);
  // The map animates forever, so settle on the document's own geometry rather
  // than on the whole page. A fixture has no map and no web fonts, so it does
  // not need the full window.
  let last = null;
  let stable = 0;
  const deadline = Date.now() + (quick ? 600 : 6000);
  const needed = quick ? 2 : 3;
  while (Date.now() < deadline) {
    const sig = await page.evaluate(() => {
      const d = document.documentElement;
      return [d.scrollWidth, d.scrollHeight, d.querySelectorAll('*').length].join('|');
    });
    if (sig === last) { if (++stable >= needed) break; } else { stable = 0; }
    last = sig;
    await page.waitForTimeout(quick ? 60 : 250);
  }
}

function prepareBuild() {
  const result = spawnSync(process.execPath, [path.join(ROOT, 'scripts', 'build-route-site.mjs'), BUILD], { cwd: ROOT, encoding: 'utf8' });
  if (result.status !== 0) throw new Error('route-site build failed:\n' + result.stderr);
}

function serve(dir) {
  return new Promise((resolve, reject) => {
    const server = spawn(process.execPath, [path.join(ROOT, 'scripts', 'serve-route-site.mjs'), dir, '0'], { cwd: ROOT, stdio: ['ignore', 'pipe', 'inherit'] });
    const timeout = setTimeout(() => reject(new Error('route server did not start')), 15000);
    server.once('error', (e) => { clearTimeout(timeout); reject(e); });
    server.stdout.on('data', (d) => {
      const m = /http:\/\/127\.0\.0\.1:(\d+)/.exec(String(d));
      if (m) { clearTimeout(timeout); resolve({ server, port: Number(m[1]) }); }
    });
  });
}

const findings = [];
const advisory = [];
const unverified = [];

const browser = await chromium.launch({ executablePath: CHROME, headless: true });
let server;
try {
  if (!FIXTURE) prepareBuild();
  const served = await serve(FIXTURE ? path.resolve(ROOT, FIXTURE_DIR || 'scripts/slop-fixture') : BUILD);
  server = served.server;
  const base = `http://127.0.0.1:${served.port}`;

  const routes = FIXTURE ? ['/'] : (ONLY ? [ONLY] : ROUTES);
  if (ONLY && !ROUTES.includes(ONLY)) throw new Error(`unknown route ${ONLY}`);
  const context = await browser.newContext();
  const page = await context.newPage();
  for (const route of routes) {
    for (const [w, h] of VIEWPORTS) {
      await page.setViewportSize({ width: w, height: h });
      await page.goto(base + route, { waitUntil: 'domcontentloaded', timeout: 60000 });
      await settle(page, QUICK);
      const result = await page.evaluate(MEASURE, {
        mapSelector: MAP_ROUTES[route] || null,
        mapIsIframe: !FIXTURE && route === '/',
      });
      for (const f of result.findings) findings.push({ ...f, route, viewport: w });
      for (const a of result.advisory) advisory.push({ ...a, route, viewport: w });
      for (const u of result.unverified) unverified.push({ ...u, route, viewport: w });
      if (SHOTS) {
        mkdirSync(path.join(OUT, 'shots'), { recursive: true });
        await page.screenshot({ path: path.join(OUT, 'shots', `${route.replace(/\W/g, '') || 'root'}-${w}.png`) });
      }
    }
  }
} finally {
  await browser?.close();
  server?.kill();
}

const s0 = findings.filter((f) => f.severity === 'S0');
mkdirSync(OUT, { recursive: true });
writeFileSync(path.join(OUT, 'findings.json'), JSON.stringify({
  generatedAt: new Date().toISOString(),
  routes: FIXTURE ? ['/'] : ROUTES,
  viewports: VIEWPORTS,
  policy: 'S0 is automatic; everything else is a declared budget and a prompt to investigate (docs/design/SLOP-ADOPTION.md §7)',
  findings, advisory, unverified,
}, null, 2));

for (const f of findings) console.log(`${f.severity} ${f.pattern} ${f.route} @${f.viewport} ${f.selector} ${JSON.stringify(f.evidence)}`);
for (const u of unverified) console.log(`UNVERIFIED ${u.pattern} ${u.route} @${u.viewport} ${u.selector} — ${u.reason}`);
console.log(`SUMMARY S0=${s0.length} findings=${findings.length} advisory=${advisory.length} unverified=${unverified.length} out=${path.relative(ROOT, OUT)}`);
process.exit(s0.length ? 1 : 0);
