// The guide's Appendix B says its checker was never executed and its fixture was
// never run: "If the checker misses these, fix the checker before auditing live
// sites." This file is that run.
//
// It does not use one fixture with every defect at once. A checker that fires on
// a page full of defects proves nothing about WHICH defect it saw. So each
// defect gets its own fixture, and two things are asserted per defect: its
// pattern fires, and no other defect's pattern fires. A base fixture with no
// defects must produce nothing at all.
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const TMP = path.join(ROOT, 'out', 'slop-fixtures');

/**
 * Distinct, substantial prose, so SP-03's 180-word floor is real.
 *
 * The vocabulary matters more than it looks. SP-03 compares character 3-grams,
 * and a first attempt used `alpha0 alpha1 alpha2 …` against `beta0 beta1 …` —
 * different words, same numbering structure — which scored 0.93 containment and
 * failed the clean fixture. Character 3-grams are sensitive to shared STRUCTURE,
 * not only shared content, so a clean fixture needs prose that differs in shape
 * as well as in vocabulary.
 */
const VOCAB = {
  alpha: ['rainfall', 'basin', 'tide', 'gauge', 'catchment', 'estuary', 'monsoon', 'runoff', 'embankment', 'canal', 'sluice', 'polder', 'waterway', 'discharge', 'sediment', 'floodplain', 'reservoir', 'weir', 'culvert', 'drainage', 'inundation', 'levee', 'outfall', 'retention'],
  beta: ['busway', 'corridor', 'depot', 'fare', 'platform', 'shelter', 'timetable', 'terminal', 'junction', 'headway', 'interchange', 'concourse', 'turnstile', 'signalling', 'rolling', 'stock', 'dispatch', 'layover', 'ridership', 'boarding', 'alighting', 'kerb', 'bay', 'loop'],
};

const words = (seed, count) => {
  const vocab = VOCAB[seed];
  let state = seed === 'alpha' ? 12345 : 98765;
  const out = [];
  for (let i = 0; i < count; i++) {
    state = (state * 1103515245 + 12345) % 2147483648;
    out.push(vocab[state % vocab.length]);
  }
  return out.join(' ');
};

const LONG = 'Donaudampfschifffahrtsgesellschaftskapitän '.repeat(4);

function page(defects) {
  const has = (d) => defects.has(d);
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>slop fixture</title>
<style>
${has('noMotion') ? '' : '@media (prefers-reduced-motion:reduce){*{animation-duration:.01ms!important;transition-duration:.01ms!important}}'}
body{margin:0;padding:16px;font-family:serif;font-size:16px;line-height:1.5}
.bar{position:fixed;top:0;left:0;right:0;height:90px;background:#fff;z-index:1000}
.wide{width:1200px;height:40px;background:#eee}
.logo{padding:8px;background:#fff}
.logo--boxed{border:1px solid #ccc}
button{padding:8px 12px}
.tiny{width:16px;height:16px;padding:0}
.void{height:60vh}
input{font-size:16px}
input.small{font-size:12px}
.spill{height:20px;overflow:visible}
</style>
</head>
<body>
${has('covered') ? '<div class="bar">chrome</div>' : ''}
<a id="top-link" href="#a">top link</a>
<img class="logo${has('boxedLogo') ? ' logo--boxed' : ''}" alt="logo" width="80" height="24" src="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='80' height='24'%3E%3C/svg%3E">
<main>
${has('void') ? '<div class="void"></div>' : ''}
<p class="${has('spill') ? 'spill' : ''}">${has('spill') ? LONG : 'short line'}</p>
<button class="${has('tiny') ? 'tiny' : ''}" aria-label="close">x</button>
<input class="${has('smallInput') ? 'small' : ''}" aria-label="query">
${has('overflow') ? '<div class="wide">wide box forces overflow</div>' : ''}
<section id="a"><h1>Alpha</h1><p>${words('alpha', 220)}</p></section>
<section id="b"><h1>${has('dupe') ? 'Alpha' : 'Beta'}</h1><p>${has('dupe') ? words('alpha', 220) : words('beta', 220)}</p></section>
${has('shortLabel') ? `<section id="d"><h2>${words('alpha', 220).split(' ').slice(0, 3).join(' ')}</h2></section>` : ''}
${has('hiddenDupe') ? `<dialog><section id="c"><h1>Alpha</h1><p>${words('alpha', 220)}</p></section></dialog>` : ''}
</main>
</body>
</html>`;
}

/** defect -> the pattern it must raise, and the viewport it must raise it at. */
const DEFECTS = {
  overflow: { pattern: 'SP-01', severity: 'S0', viewport: 390 },
  spill: { pattern: 'SP-12', severity: 'S1', viewport: 390 },
  covered: { pattern: 'SP-13', severity: 'S0', viewport: 390 },
  tiny: { pattern: 'AX-02', severity: 'S1', viewport: 390 },
  smallInput: { pattern: 'FM-01', severity: 'S1', viewport: 390 },
  void: { pattern: 'MSH-03', severity: 'S1', viewport: 390 },
  dupe: { pattern: 'SP-03', severity: 'S0', viewport: 390 },
  noMotion: { pattern: 'MO-07', severity: 'S1', viewport: 390 },
  boxedLogo: { pattern: 'LG-01', severity: 'S1', viewport: 390 },
};

// ── IF-01: the map inside a frame ───────────────────────────────────────────
//
// The dashboard's map is iframe#city-map, and MP-01 on `/` was UNVERIFIED for
// as long as the checker could not enter the frame. A check that cannot reach
// the surface it is about must be proved on a surface it CAN reach, or the
// branch is a comment. So: a parent that is nothing but a frame, and a child
// whose map either fills it or does not.
//
// The docked panel is opaque, so it decides its own points and the map share
// falls below 60. The clean child has no panel and the map fills the frame.
const IFRAME_PARENT = `<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>iframe fixture</title>
<style>
@media (prefers-reduced-motion:reduce){*{animation-duration:.01ms!important;transition-duration:.01ms!important}}
html,body{margin:0;padding:0;height:100%}
iframe{display:block;width:100%;height:100%;border:0}
</style></head>
<body><iframe id="city-map" title="map" src="/child.html"></iframe></body></html>`;

const iframeChild = (docked) => `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>child</title>
<style>
html,body{margin:0;padding:0;height:100%}
#atlas-map{position:absolute;left:0;top:0;bottom:0;width:${docked ? '25%' : '100%'};background:#134}
.dock{position:absolute;right:0;top:0;bottom:0;width:75%;background:#eee}
</style></head>
<body><div id="atlas-map"></div>${docked ? '<div class="dock"></div>' : ''}</body></html>`;

function runFixture(name, defects, extra = {}) {
  const dir = path.join(TMP, name);
  mkdirSync(dir, { recursive: true });
  // serve-route-site.mjs maps / to /index.html, the way the Worker does, and
  // refuses to serve a directory without one. Anything else it serves by name.
  writeFileSync(path.join(dir, 'index.html'), extra.parent || page(defects));
  for (const [file, content] of Object.entries(extra.files || {})) {
    writeFileSync(path.join(dir, file), content);
  }
  const result = spawnSync(process.execPath, [
    path.join(ROOT, 'scripts', 'slop-check.mjs'),
    '--fixture', `--fixture-dir=${dir}`, '--quick',
    ...(extra.args || []),
  ], { cwd: ROOT, encoding: 'utf8' });
  if (result.error) throw result.error;
  assert.ok([0, 1, 2].includes(result.status), result.stderr || `${name}: checker did not return a verdict`);
  const packet = JSON.parse(readFileSync(path.join(dir, 'evidence', 'findings.json'), 'utf8'));
  return { packet, exitCode: result.status, stdout: result.stdout };
}

rmSync(TMP, { recursive: true, force: true });

// 1. A page with no defects must produce nothing. Every later assertion depends
//    on this: otherwise a check could be firing on the fixture's own furniture.
const base = runFixture('base', new Set());
assert.deepEqual(base.packet.findings, [],
  `the clean fixture must raise nothing, raised: ${base.packet.findings.map((f) => f.pattern).join(', ')}`);
assert.equal(base.exitCode, 0, 'the clean fixture exits zero');

// 2. Each defect raises its own pattern and no other defect's.
for (const [defect, expected] of Object.entries(DEFECTS)) {
  const { packet, exitCode } = runFixture(defect, new Set([defect]));
  const raised = packet.findings.filter((f) => f.pattern === expected.pattern);
  assert.ok(raised.length > 0, `${defect}: expected ${expected.pattern}, got ${packet.findings.map((f) => f.pattern).join(', ') || 'nothing'}`);
  assert.ok(
    raised.some((f) => f.viewport === expected.viewport),
    `${defect}: ${expected.pattern} must fire at ${expected.viewport}px`,
  );
  assert.ok(
    raised.every((f) => f.severity === expected.severity),
    `${defect}: ${expected.pattern} should be ${expected.severity}, got ${raised.map((f) => f.severity).join(',')}`,
  );

  const others = Object.entries(DEFECTS)
    .filter(([d]) => d !== defect)
    .map(([, e]) => e.pattern);
  const crosstalk = packet.findings.filter((f) => others.includes(f.pattern));
  assert.deepEqual(crosstalk, [],
    `${defect}: raised another defect's pattern — ${crosstalk.map((f) => `${f.pattern} ${f.selector}`).join(', ')}`);

  assert.equal(exitCode, expected.severity === 'S0' ? 1 : 0,
    `${defect}: exit code must follow S0 only, not S1`);
}

// 2b. Text that is not rendered is not a duplicate. A closed <dialog> repeating
//     a visible section's prose must raise nothing: this was the source of all
//     30 standing SP-03 findings on `/` before December 2026.
const hidden = runFixture('hidden-dupe', new Set(['hiddenDupe']));
assert.deepEqual(hidden.packet.findings, [],
  `a closed dialog repeating visible text must raise nothing, raised: ${hidden.packet.findings.map((f) => `${f.pattern} ${JSON.stringify(f.evidence)}`).join('; ')}`);

// 2c. A short label is not a duplicate: a two-word section whose words also
//     appear in a long section must raise nothing (Dec 2026, "Pantauan kota").
const label = runFixture('short-label', new Set(['shortLabel']));
const labelDupes = label.packet.findings.filter((f) => f.pattern === 'SP-03');
assert.deepEqual(labelDupes, [],
  `a short label section must raise no SP-03, raised: ${labelDupes.map((f) => `${f.pattern} ${JSON.stringify(f.evidence)}`).join('; ')}`);

rmSync(TMP, { recursive: true, force: true });
console.log(`PASS slop-check fixture: a clean page raises nothing, and each of ${Object.keys(DEFECTS).length} defects raises its own pattern and no other`);

// 3. IF-01. A frame whose map fills it raises nothing; a frame whose map is
//    mostly covered by an opaque docked panel raises MP-01 — and the finding
//    has to name the CHILD's map, because a number about the frame's rect is
//    not a number about the map.
const frameArgs = ['--iframe-map=#city-map:#atlas-map'];
const cleanFrame = runFixture('iframe-clean', new Set(), {
  parent: IFRAME_PARENT,
  files: { 'child.html': iframeChild(false) },
  args: frameArgs,
});
assert.deepEqual(cleanFrame.packet.findings, [],
  `a frame whose map fills it must raise nothing, raised: ${cleanFrame.packet.findings.map((f) => f.pattern).join(', ')}`);
assert.deepEqual(cleanFrame.packet.unverified, [],
  `the frame was reachable, so nothing on this route may be UNVERIFIED: ${JSON.stringify(cleanFrame.packet.unverified)}`);

const dockedFrame = runFixture('iframe-docked', new Set(), {
  parent: IFRAME_PARENT,
  files: { 'child.html': iframeChild(true) },
  args: frameArgs,
});
const mp = dockedFrame.packet.findings.filter((f) => f.pattern === 'MP-01');
assert.ok(mp.length > 0,
  `a frame whose map is 25% of it must raise MP-01, got ${dockedFrame.packet.findings.map((f) => f.pattern).join(', ') || 'nothing'}`);
assert.ok(mp.every((f) => f.severity === 'S1'), 'map share is a budget, not an automatic failure');
assert.ok(mp.every((f) => f.selector.includes('#atlas-map')),
  `the finding must name the map inside the frame, got ${mp.map((f) => f.selector).join(', ')}`);
// The number has to be the MAP's share, not the frame's. The frame is 100% of
// this parent; the map is about a quarter of it. A checker that measured the
// frame's rect would report 100 and pass.
assert.ok(mp.every((f) => f.evidence.visibleSharePct < 60 && f.evidence.frameSharePct > 90),
  `visibleSharePct must be the map's share and frameSharePct the frame's: ${JSON.stringify(mp.map((f) => f.evidence))}`);
assert.equal(dockedFrame.exitCode, 0, 'MP-01 is S1, so the run still exits zero');
const others = Object.values(DEFECTS).map((e) => e.pattern);
assert.deepEqual(dockedFrame.packet.findings.filter((f) => others.includes(f.pattern)), [],
  `the docked frame raised another defect's pattern: ${dockedFrame.packet.findings.filter((f) => others.includes(f.pattern)).map((f) => f.pattern).join(', ')}`);

const unreadableFrame = runFixture('iframe-map-unavailable', new Set(), {
  parent: IFRAME_PARENT,
  files: { 'child.html': '<!doctype html><html lang="en"><body><p>Map unavailable</p></body></html>' },
  args: frameArgs,
});
assert.equal(unreadableFrame.exitCode, 2, 'a missing primary map must stop the gate');
assert.equal(unreadableFrame.packet.verdict, 'unverified');
assert.ok(unreadableFrame.packet.unverified.some(f => f.pattern === 'MP-01/IF-02' && /holds no #atlas-map/.test(f.reason)),
  'the receipt explains why the primary frame could not be measured');

const atlasArgs = ['--fixture-map=#atlas-map'];
const veiledAtlas = iframeChild(false).replace('</body>',
  '<div id="atlas-map-loading" style="position:absolute;inset:0;background:white">Loading map</div></body>');
const recoveredAtlas = runFixture('atlas-recovered', new Set(), {
  parent: veiledAtlas.replace('</body>',
    `<script>setTimeout(() => document.getElementById('atlas-map-loading').hidden = true, 500)</script></body>`),
  args: atlasArgs,
});
assert.equal(recoveredAtlas.exitCode, 0, 'the checker must wait until a standalone map is visible');
assert.deepEqual(recoveredAtlas.packet.advisory.filter(f => f.pattern === 'MP-01').map(f => f.evidence.visibleSharePct), [100, 100]);

const unavailableAtlas = runFixture('atlas-veiled', new Set(), {
  parent: veiledAtlas.replace('Loading map', 'Map unavailable'),
  args: atlasArgs,
});
assert.equal(unavailableAtlas.exitCode, 2, 'a standalone map under a persistent loading veil must stop the gate');
assert.equal(unavailableAtlas.packet.verdict, 'unverified');
assert.deepEqual(unavailableAtlas.packet.unverified.filter(f => f.pattern === 'MP-01').map(f => f.viewport), [390, 1440]);
assert.ok(unavailableAtlas.packet.unverified.some(f => f.pattern === 'MP-01' && /veil never lifted/.test(f.reason)),
  'the receipt identifies the veil as the reason the standalone map could not be measured');

rmSync(TMP, { recursive: true, force: true });
console.log('PASS slop-check map fixtures: visible maps are measured, a dock reduces map share, and missing or veiled maps stop the gate');
