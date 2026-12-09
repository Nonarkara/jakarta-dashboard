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
//      embeds its map in `iframe#city-map`. So the map-share sampling walks
//      INTO the frame: the parent decides whether a point shows the frame and
//      the child decides what the frame shows there (IF-01). A frame that
//      cannot be entered is reported UNVERIFIED with the reason, never guessed
//      and never passed (IF-02).
//
// It also deliberately does NOT measure what already has a gate: chrome cost
// belongs to chrome-census.mjs, and HTTP 4xx belongs to the smokes. A second
// implementation of a rule that already has a gate is how the census went
// missing from CI.
//
// Severity follows docs/design/SLOP-ADOPTION.md §7: S0 fails always. A new S1
// fails (through slop-ratchet.mjs) until it is fixed or named in STYLE.md.
// Budgets stay advisory prompts. No scores. S0 and unverified primary maps
// stop this script; gate-local.sh runs the ratchet as the next step.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { suppress, readEntries } from './slop-suppress.mjs';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const BUILD = path.join(ROOT, 'out', 'route-site');

const argv = process.argv.slice(2);
const ONLY = argv.find((a) => a.startsWith('--route='))?.slice('--route='.length);
const SHOTS = argv.includes('--shots');
const FIXTURE = argv.includes('--fixture');
const FIXTURE_DIR = argv.find((a) => a.startsWith('--fixture-dir='))?.slice('--fixture-dir='.length);
const FIXTURE_MAP = argv.find((a) => a.startsWith('--fixture-map='))?.slice('--fixture-map='.length);
const QUICK = argv.includes('--quick');
// The fixture falsifier has to be able to exercise the iframe branch, so the
// frame pair can be named on the command line. A fixture never gets the
// product's own frame config: the product's routes are measured, not the
// fixture's.
const IFRAME_ARG = argv.find((a) => a.startsWith('--iframe-map='))?.slice('--iframe-map='.length);
const FIXTURE_IFRAME = IFRAME_ARG
  ? { iframe: IFRAME_ARG.split(':')[0], childMap: IFRAME_ARG.split(':')[1] }
  : null;

// A fixture run must not overwrite the real evidence packet: the falsifier runs
// after the real check in the gate, and it used to leave the packet describing a
// 60vh-void fixture instead of the product.
const OUT = FIXTURE && FIXTURE_DIR
  ? path.resolve(ROOT, FIXTURE_DIR, 'evidence')
  : path.join(ROOT, 'out', FIXTURE ? 'slop-fixture' : 'slop');

// The routes that SHIP. /atlas-open is deliberately absent: build-route-site.mjs
// builds it as a measurement variant for the chrome census, injecting a drawer
// opener into the atlas, and it is not a page a reader can reach. Measuring it
// for occlusion produced 24 S0 that no user could ever meet — a gate must not
// fail on a page that does not exist.
const ROUTES = ['/', '/atlas', '/research'];
if (ONLY && !ROUTES.includes(ONLY)) throw new Error(`unknown route ${ONLY}`);
const routes = FIXTURE ? ['/'] : (ONLY ? [ONLY] : ROUTES);

// A route whose map lives in the same document can be sampled for visible map
// share. A route whose map is an iframe cannot be sampled by the parent alone —
// see IF-01.
const MAP_ROUTES = { '/atlas': '#atlas-map' };

// A route whose map is a SAME-ORIGIN child frame. The frame is walked into, not
// reported as unverifiable: the dashboard embeds /atlas in iframe#city-map, and
// a reader of the dashboard sees the map, so the instrument has to see it too.
const IFRAME_MAPS = { '/': { iframe: '#city-map', childMap: '#atlas-map' } };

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

  // getComputedStyle belongs to the element's OWN window. A parent measuring a
  // child frame has to ask the child's window, or it reads the parent's cascade
  // for an element the parent's cascade does not contain.
  const bgAlpha = (el) => {
    const win = (el.ownerDocument && el.ownerDocument.defaultView) || window;
    const bg = win.getComputedStyle(el).backgroundColor;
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
  //
  // This is a FACTORY, not a function, because the dashboard's map lives in a
  // child frame: the parent decides whether a point shows the frame, and the
  // CHILD decides what the frame shows at that point. One decider bound to the
  // parent window can answer the first question and never the second.
  const makeDecider = (d) => {
    const root = d.documentElement;
    const rects = [];
    if (d.body) {
      const walker = d.createTreeWalker(d.body, NodeFilter.SHOW_TEXT);
      let node;
      while ((node = walker.nextNode())) {
        if (!node.textContent.trim()) continue;
        const owner = node.parentElement;
        if (!owner || !painted(owner)) continue;
        const range = d.createRange();
        range.selectNodeContents(node);
        for (const q of range.getClientRects()) {
          if (q.width > 0 && q.height > 0) rects.push({ left: q.left, right: q.right, top: q.top, bottom: q.bottom, owner });
        }
      }
    }

    // The element that decides what a point shows. body and html are the page
    // surface, not a decider: a page background is not occupancy.
    //
    // IFRAME belongs with IMG/CANVAS/VIDEO/SVG. It is a replaced element whose
    // content is painted, so a point over it is OCCUPIED. Before this it was
    // not: a frame is transparent to a background-colour test, so the checker
    // fell through to the page behind it and read the dashboard's map panel as
    // dead space. What the frame shows at that point is the child's question.
    return (x, y) => {
      for (const el of d.elementsFromPoint(x, y)) {
        if (el === d.body || el === root) break;
        if (!painted(el)) continue;
        if (/^(IMG|CANVAS|VIDEO|SVG|IFRAME)$/.test(el.tagName)) return el;
        if (bgAlpha(el) >= 0.5) return el;
      }
      return rects.find((q) => x >= q.left && x <= q.right && y >= q.top && y <= q.bottom)?.owner || null;
    };
  };

  const decidedAt = makeDecider(document);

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
    const cs = getComputedStyle(el);
    const b = el.getBoundingClientRect();
    // A visually-hidden carrier is not a layout box. The pattern is a 1x1 box
    // with overflow:hidden and clip-path:inset(50%) (jakarta-design.css:126), and
    // its text rects necessarily extend far outside it — that is the point. The
    // first run reported the masthead's hidden <h1> and the source-status live
    // region as text spilling 124px right.
    if (b.width <= 2 || b.height <= 2) continue;
    if (cs.clipPath !== 'none' || (cs.clip && cs.clip !== 'auto')) continue;
    // Text inside a box that scrolls ITSELF is not spilling: every character is
    // reachable and the page does not bleed. `p.formula` is white-space:pre with
    // overflow-x:auto (research.html:56) — a formula block that scrolls instead
    // of wrapping, which is the right choice for a formula, and the first run
    // reported it as text spilling 15px right at 320px. A box that does not
    // scroll is still held to the rule.
    if (/(auto|scroll)/.test(cs.overflowX + cs.overflowY)) continue;
    const range = document.createRange();
    range.selectNodeContents(el);
    const rects = [...range.getClientRects()].filter((q) => q.width > 0 && q.height > 0);
    if (!rects.length) continue;
    let L = 1e9, R = -1e9, T = 1e9, B = -1e9;
    for (const q of rects) { L = Math.min(L, q.left); R = Math.max(R, q.right); T = Math.min(T, q.top); B = Math.max(B, q.bottom); }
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
  // The sampling is inlined in the block below because it needs the owner of
  // each occupied cell, not just the fact of it.

  // ── MSH-03 void occupancy ────────────────────────────────────────────────
  {
    const rows = [];
    const rowOwners = [];
    for (let iy = 0; iy < 32; iy++) {
      let occupied = 0;
      const owners = new Set();
      for (let ix = 0; ix < 48; ix++) {
        const x = (ix + 0.5) * vw / 48;
        for (const f of [0.25, 0.5, 0.75]) {
          const d = decidedAt(x, (iy + f) * vh / 32);
          if (d) { occupied++; owners.add(d); break; }
        }
      }
      rows.push(occupied >= 48 * 0.6);
      rowOwners.push(owners);
    }
    let run = 0;
    let max = 0;
    let bandEnd = 0;
    rows.forEach((o, i) => { run = o ? 0 : run + 1; if (run > max) { max = run; bandEnd = i; } });
    const voidPct = Math.round((max / 32) * 100);
    if (voidPct > 33) {
      // A void is only excusable by a NAMED job, so the finding has to say what
      // owns the band. Without this a route-wide suppression is the only kind an
      // allowlist can express, and that hides every future hole on the page as
      // well as this one. `under` is the topmost element at the band's centre;
      // `occupiedBy` is what actually fills the band's occupied cells, which is
      // the more useful of the two — a band can be 40% full of a figure grid and
      // still fail a 60% row test, and the grid is the thing to name.
      const bandStart = bandEnd - max + 1;
      const yMid = ((bandStart) + (bandEnd + 1)) / 2 * vh / 32;
      let owner = null;
      for (const el of document.elementsFromPoint(vw / 2, yMid)) {
        if (el === document.body || el === doc) break;
        owner = el;
        break;
      }
      const inside = new Set();
      for (let iy = bandStart; iy <= bandEnd; iy++) for (const el of rowOwners[iy]) inside.add(el);
      // Report the LANDMARK each owner belongs to, not the leaf that carries the
      // text: `div>b:nth-child(1)` says nothing an allowlist can name, while
      // `div#figures` does. A leaf with no identified ancestor reports itself.
      const landmark = (el) => {
        let p = el;
        while (p && p !== document.body) { if (p.id) return sel(p); p = p.parentElement; }
        return sel(el);
      };
      F.push({
        pattern: 'MSH-03', severity: 'S1', selector: 'first-screen',
        evidence: {
          voidPct, rule: '<=33',
          bandTop: Math.round(bandStart * vh / 32), bandBottom: Math.round((bandEnd + 1) * vh / 32),
          under: owner ? sel(owner) : null,
          occupiedBy: [...new Set([...inside].map(landmark))].slice(0, 8),
        },
        fix: 'RB-03: shrink the first unnecessary expansion; a void needs a named job',
      });
    }
  }

  const mapIsVeiled = (d) => {
    const veil = d.getElementById('atlas-map-loading');
    if (!veil) return false;
    const { width, height } = veil.getBoundingClientRect();
    return width > 0 && height > 0 && d.defaultView.getComputedStyle(veil).visibility === 'visible';
  };

  // ── MP-01 visible map share (O19), same-document routes only ─────────────
  if (opts.mapSelector) {
    const mapEl = document.querySelector(opts.mapSelector);
    if (!mapEl) {
      U.push({ pattern: 'MP-01', selector: opts.mapSelector, reason: 'the map element is missing' });
    } else if (mapIsVeiled(document)) {
      U.push({ pattern: 'MP-01', selector: opts.mapSelector, reason: 'the map veil never lifted' });
    } else {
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
  } else if (opts.iframeMap) {
    // IF-01/IF-02. The dashboard's map is iframe#city-map. A parent may not
    // claim a pass for a child it cannot see — but it may not claim ignorance
    // for a child it CAN see either, and this one is same-origin. So the parent
    // decides whether a point shows the frame, and the CHILD decides what the
    // frame shows at that point. Nothing is guessed.
    //
    // Stated limit: elementsFromPoint skips pointer-events:none, so an opaque
    // overlay that also declines the pointer would read as map. Nothing in this
    // product does that; a change that introduced it would have to be caught by
    // the visual review, because no hit-test can see it.
    const frameEl = document.querySelector(opts.iframeMap.iframe);
    let child = null;
    try { child = frameEl && frameEl.contentDocument; } catch { child = null; }
    if (!frameEl || !child || !child.body) {
      U.push({
        pattern: 'MP-01/IF-02', selector: opts.iframeMap.iframe,
        reason: frameEl
          ? 'the frame is cross-origin, so this document cannot sample what the reader sees'
          : 'the frame element is not in the document',
      });
    } else {
      const childMap = child.querySelector(opts.iframeMap.childMap);
      if (!childMap) {
        U.push({
          pattern: 'MP-01/IF-02', selector: opts.iframeMap.iframe,
          reason: `the frame loaded but holds no ${opts.iframeMap.childMap}`,
        });
      } else if (mapIsVeiled(child)) {
        U.push({
          pattern: 'MP-01/IF-02', selector: opts.iframeMap.iframe,
          reason: 'the map veil never lifted, so every point over the frame is the veil and not the map',
        });
      } else {
        // The child's coordinate space starts at the frame's content box.
        const fr = frameEl.getBoundingClientRect();
        const ox = fr.left + frameEl.clientLeft;
        const oy = fr.top + frameEl.clientTop;
        const cvw = child.documentElement.clientWidth;
        const cvh = child.documentElement.clientHeight;
        const childDecide = makeDecider(child);
        let mapPoints = 0;
        let total = 0;
        let inFrame = 0;
        for (let iy = 0; iy < 32; iy++) {
          for (let ix = 0; ix < 32; ix++) {
            const x = (ix + 0.5) * vw / 32;
            const y = (iy + 0.5) * vh / 32;
            total++;
            if (decidedAt(x, y) !== frameEl) continue;
            inFrame++;
            const cx = x - ox;
            const cy = y - oy;
            if (cx < 0 || cy < 0 || cx > cvw || cy > cvh) continue;
            const cd = childDecide(cx, cy);
            if (cd && (cd === childMap || childMap.contains(cd))) mapPoints++;
          }
        }
        const pct = Math.round((mapPoints / total) * 100);
        const evidence = {
          visibleSharePct: pct,
          frameSharePct: Math.round((inFrame / total) * 100),
          rule: '>=60',
          note: 'O19 sampled across both documents: the parent decides the frame, the child decides the map',
        };
        if (pct < 60) {
          F.push({
            pattern: 'MP-01', severity: 'S1',
            selector: `${opts.iframeMap.iframe} ${opts.iframeMap.childMap}`,
            evidence,
            fix: 'RB-04: dock panels as instruments; slim the bars; remove any load modal',
          });
        } else {
          A.push({
            pattern: 'MP-01', selector: `${opts.iframeMap.iframe} ${opts.iframeMap.childMap}`,
            evidence: { ...evidence, status: 'pass' },
          });
        }
      }
    }
  }

  // ── SP-03 duplication, script-aware ──────────────────────────────────────
  {
    // Only what is rendered counts. A section inside a closed <dialog> has
    // innerText but no pixels; comparing it against the visible panel it
    // summarises produced all 30 standing SP-03 findings on `/` (Dec 2026),
    // and a detector that cries on every run trains every agent to ignore it.
    const nodes = [...document.querySelectorAll('section,main>div')].filter((el) =>
      !el.closest('dialog:not([open])') &&
      (typeof el.checkVisibility !== 'function' ||
        el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })));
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
        // A label is not a duplicate. Trigram containment is measured against the
        // SHORTER text, so a two-word section ("Pantauan kota") is "contained" in
        // any long neighbour that happens to use those words. Below eight words
        // (forty characters in Thai/CJK) there is no prose to duplicate.
        const shorter = sections[i].length <= sections[j].length ? sections[i] : sections[j];
        if (/[\u0E00-\u0E7F\u4E00-\u9FFF]/.test(shorter) ? shorter.length < 40 : shorter.split(/\s+/).filter(Boolean).length < 8) continue;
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

/**
 * STYLE.md's escape hatch, made real. The rules live in
 * scripts/slop-suppress.mjs so the allowlist test can drive them without a
 * browser; this only supplies the file.
 */
const ALLOWLIST = readEntries(() => readFileSync(path.join(ROOT, 'slop-allowlist.json'), 'utf8'));
const suppressFor = (findings, route, viewport) => suppress(findings, route, ALLOWLIST, viewport);

async function settle(page, quick) {
  await page.waitForFunction(
    () => document.readyState !== 'loading' && !!document.querySelector('main, body'),
    undefined,
    { timeout: 30000, polling: 100 },
  );
  await page.waitForFunction(() => !document.fonts || document.fonts.status === 'loaded',
    undefined, { timeout: 15000, polling: 100 });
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

/**
 * Wait for tiles past the loading veil on both map routes. A persistent veil
 * can contain an outage message even while the map element exists underneath.
 *
 * On timeout, collect the rest of the evidence. An unverified primary map
 * stops the gate after the report is written.
 */
async function waitForMap(page, selector, iframe) {
  const mapDocument = iframe ? page.frameLocator(iframe) : page;
  const timeout = QUICK ? 1000 : 45000;
  const deadline = Date.now() + timeout;
  try {
    await mapDocument.locator(selector).waitFor({ state: 'attached', timeout });
    await mapDocument.locator('#atlas-map-loading').waitFor({
      state: 'hidden', timeout: Math.max(1, deadline - Date.now()),
    });
  } catch {
    return;
  }
  if (!QUICK) await page.waitForTimeout(3000);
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
const suppressedAll = [];

const browser = await chromium.launch({ executablePath: CHROME, headless: true });
let server;
try {
  if (!FIXTURE) prepareBuild();
  const served = await serve(FIXTURE ? path.resolve(ROOT, FIXTURE_DIR || 'scripts/slop-fixture') : BUILD);
  server = served.server;
  const base = `http://127.0.0.1:${served.port}`;

  const context = await browser.newContext();
  const page = await context.newPage();
  for (const route of routes) {
    for (const [w, h] of VIEWPORTS) {
      await page.setViewportSize({ width: w, height: h });
      const response = await page.goto(base + route, { waitUntil: 'domcontentloaded', timeout: 60000 });
      if (!response?.ok()) throw new Error(`Cannot audit ${route} @${w}px: HTTP ${response?.status() ?? 'unknown'}`);
      await settle(page, QUICK);
      const iframeMap = FIXTURE ? FIXTURE_IFRAME : (IFRAME_MAPS[route] || null);
      const mapSelector = FIXTURE ? (FIXTURE_MAP || null) : (MAP_ROUTES[route] || null);
      if (iframeMap || mapSelector) {
        await waitForMap(page, iframeMap?.childMap || mapSelector, iframeMap?.iframe);
      }
      const result = await page.evaluate(MEASURE, { mapSelector, iframeMap });
      const { kept, suppressed } = suppressFor(result.findings, route, w);
      for (const f of kept) findings.push({ ...f, route, viewport: w });
      for (const f of suppressed) suppressedAll.push({ ...f, route, viewport: w });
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
const unverifiedMaps = unverified.filter(({ pattern }) => pattern === 'MP-01' || pattern === 'MP-01/IF-02');
const verdict = s0.length ? 'failed' : unverifiedMaps.length ? 'unverified' : 'passed';
mkdirSync(OUT, { recursive: true });
writeFileSync(path.join(OUT, 'findings.json'), JSON.stringify({
  generatedAt: new Date().toISOString(),
  routes,
  viewports: VIEWPORTS,
  policy: 'S0 fails, a new S1 fails until fixed or named in STYLE.md, unreadable primary maps are unverified, budgets are prompts (docs/design/SLOP-ADOPTION.md §7)',
  verdict,
  findings, advisory, unverified, suppressed: suppressedAll,
}, null, 2));

for (const f of findings) console.log(`${f.severity} ${f.pattern} ${f.route} @${f.viewport} ${f.selector} ${JSON.stringify(f.evidence)}`);
for (const s of suppressedAll) console.log(`SUPPRESSED ${s.pattern} ${s.route} @${s.viewport} ${s.selector} — ${s.suppressedBy}`);
for (const u of unverified) console.log(`UNVERIFIED ${u.pattern} ${u.route} @${u.viewport} ${u.selector} — ${u.reason}`);
console.log(`SUMMARY verdict=${verdict} S0=${s0.length} findings=${findings.length} suppressed=${suppressedAll.length} advisory=${advisory.length} unverified=${unverified.length} out=${path.relative(ROOT, OUT)}`);
process.exit(verdict === 'failed' ? 1 : verdict === 'unverified' ? 2 : 0);
