// The allowlist is only worth anything if it stays true. Two things can drift:
// the owner edits STYLE.md and the quote no longer says what the row claims, or
// a refactor moves the selector the row points at. Both are checked here, and
// the checks are shown to fail on a planted drift.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { suppress } from './slop-suppress.mjs';

const ROOT = new URL('../', import.meta.url);
const read = (rel) => readFileSync(new URL(rel, ROOT), 'utf8');

const style = read('STYLE.md');
const allowlist = JSON.parse(read('slop-allowlist.json'));

/** A selector row names a file and a line-ish anchor; confirm the file still holds it. */
function selectorExists(selector) {
  const file = selector.match(/^(public\/[\w.-]+)/)?.[1];
  if (!file) return false;
  const source = read(file);
  const token = selector.match(/:\d+ (\S+)/)?.[1];
  if (token) return source.includes(token);
  // A census row names no single token; the file must at least exist and be non-empty.
  return source.length > 0;
}

for (const entry of allowlist.entries) {
  assert.ok(entry.pattern, 'every row names the pattern it suppresses');
  assert.ok(entry.reason, `every row says why (${entry.pattern})`);
  assert.ok(entry.expires, `every row expires (${entry.pattern})`);
  assert.ok(
    style.includes(entry.styleQuote),
    `${entry.pattern}: STYLE.md no longer contains the quoted line — the row is stale`,
  );
  assert.ok(
    selectorExists(entry.selector),
    `${entry.pattern}: the selector "${entry.selector}" is no longer in the tree`,
  );
}

for (const row of allowlist.notSuppressible) {
  assert.ok(
    style.includes(row.styleQuote),
    `a preservation constraint lost its STYLE.md line: ${row.styleQuote.slice(0, 48)}…`,
  );
  assert.ok(row.why, 'every non-suppression says why it is not a row');
}

// A suppression that outlives its decision is how a deliberate choice becomes a
// permanent excuse. An expired row must be visible, not silently honoured.
const today = new Date().toISOString().slice(0, 10);
for (const entry of allowlist.entries) {
  assert.ok(
    entry.expires > today,
    `${entry.pattern}: the allowlist row expired on ${entry.expires} — re-decide it or let the finding re-open`,
  );
}

// Falsifiers. A check that has never failed protects nothing.
const staleQuote = { ...allowlist.entries[0], styleQuote: 'a line the owner never wrote' };
assert.equal(style.includes(staleQuote.styleQuote), false,
  'a quote that is not in STYLE.md must not satisfy the check');

const missingSelector = 'public/app.js:478 .a-class-that-was-deleted';
assert.equal(selectorExists(missingSelector), false,
  'a selector that is not in the tree must not satisfy the check');

// ── the reading itself, driven without a browser ─────────────────────────────
//
// The allowlist was decorative for a week because nothing proved the checker
// ever consulted it. These drive the real function with the real rows.
const researchRow = allowlist.entries.find((e) => e.pattern === 'MSH-03');
assert.ok(researchRow, 'the research void row exists');

const voidFinding = {
  pattern: 'MSH-03', severity: 'S1', selector: 'first-screen',
  evidence: { voidPct: 41, occupiedBy: ['div#figures', 'p#fig-buildings'] },
};

const real = suppress([voidFinding], '/research', allowlist.entries);
assert.equal(real.kept.length, 0, 'the figure-grid void on /research is suppressed');
assert.equal(real.suppressed.length, 1, 'a suppression is LISTED, never silent');
assert.equal(real.suppressed[0].suppressedBy, researchRow.styleQuote,
  'the listing names the STYLE.md line that excused it');
for (const expires of ['2020-01-01', today, '2099-02-31', 'one day', undefined]) {
  const result = suppress([voidFinding], '/research', [{ ...researchRow, expires }]);
  assert.equal(result.kept.length, 1, 'an expired or invalid allowance must not hide a finding');
}

// An S0 is never suppressible, whatever the row says.
const s0 = suppress([{ ...voidFinding, severity: 'S0' }], '/research', allowlist.entries);
assert.equal(s0.kept.length, 1, 'S0 must never be suppressed');

// The row is narrowed by route…
assert.equal(suppress([voidFinding], '/atlas', allowlist.entries).kept.length, 1,
  'a row scoped to one route must not suppress another route');

// …and by evidence. This is the one that matters: without it the row would be
// a blanket suppression of every future hole on the page.
const otherVoid = suppress([{ ...voidFinding, evidence: { voidPct: 60, occupiedBy: ['section#h-live'] } }], '/research', allowlist.entries);
assert.equal(otherVoid.kept.length, 1,
  'a void on /research that is NOT the figure grid must still report');

// A row that names a pattern nothing raised suppresses nothing.
assert.equal(suppress([voidFinding], '/research', []).kept.length, 1,
  'an empty allowlist suppresses nothing');

// ── the width narrowing, on the real MP-01 row ───────────────────────────────
//
// The dashboard's map is 58% at 1440 and 90% at 390. Only the first is a
// decision, so the row carries a viewport — and a row that ignored it would
// swallow a phone regression along with the laptop composition.
// The 58% exception was withdrawn (the map is the hero). The narrowing rules
// are still proven, on a fixture row, and no real MP-01 row may come back.
assert.equal(allowlist.entries.filter((e) => e.pattern === 'MP-01').length, 0,
  'no allowance may shrink the hero map below its floor');
const mapRow = { pattern: 'MP-01', route: '/', viewport: 1440, evidenceMin: { visibleSharePct: 58 }, expires: '2999-01-01' };
const mapFinding = {
  pattern: 'MP-01', severity: 'S1', selector: '#city-map #atlas-map',
  evidence: { visibleSharePct: 58, frameSharePct: 62 },
};
assert.equal(suppress([mapFinding], '/', [mapRow], 1440).kept.length, 0,
  'the 1440 map share is suppressed');
assert.equal(suppress([mapFinding], '/', [mapRow], 390).kept.length, 1,
  'the same finding at 390 must still report');
assert.equal(suppress([mapFinding], '/', [mapRow], 1024).kept.length, 1,
  'the same finding at 1024 must still report');
assert.equal(suppress([mapFinding], '/atlas', [mapRow], 1440).kept.length, 1,
  'the row is scoped to the dashboard, not to every route');
// …and by value: the owner accepted 58%, not whatever 1440 happens to measure.
assert.equal(suppress([{ ...mapFinding, evidence: { visibleSharePct: 30, frameSharePct: 34 } }], '/', [mapRow], 1440).kept.length, 1,
  'a map that shrinks below the accepted 58% at 1440 must still report');
assert.equal(suppress([{ ...mapFinding, evidence: {} }], '/', [mapRow], 1440).kept.length, 1,
  'a finding with no measured share cannot be excused by a floor');
assert.equal(suppress([{ ...mapFinding, evidence: { visibleSharePct: '58' } }], '/', [mapRow], 1440).kept.length, 1,
  'a text value is not a measured map share');

console.log(`PASS slop allowlist: ${allowlist.entries.length} suppressions and ${allowlist.notSuppressible.length} preservation constraints still match STYLE.md and the tree, none expired; S0 is never suppressed, a suppression is listed, and route/viewport/evidence/floor narrowing all bite`);
