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
const PACKET = path.join(ROOT, 'out', 'slop', 'findings.json');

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

function runFixture(name, defects) {
  const dir = path.join(TMP, name);
  mkdirSync(dir, { recursive: true });
  // serve-route-site.mjs maps / to /index.html, the way the Worker does, and
  // refuses to serve a directory without one.
  writeFileSync(path.join(dir, 'index.html'), page(defects));
  const result = spawnSync(process.execPath, [
    path.join(ROOT, 'scripts', 'slop-check.mjs'),
    '--fixture', `--fixture-dir=${dir}`, '--quick',
  ], { cwd: ROOT, encoding: 'utf8' });
  if (result.error) throw result.error;
  const packet = JSON.parse(readFileSync(PACKET, 'utf8'));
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

rmSync(TMP, { recursive: true, force: true });
console.log(`PASS slop-check fixture: a clean page raises nothing, and each of ${Object.keys(DEFECTS).length} defects raises its own pattern and no other`);
