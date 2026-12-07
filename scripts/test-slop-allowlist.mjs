// The allowlist is only worth anything if it stays true. Two things can drift:
// the owner edits STYLE.md and the quote no longer says what the row claims, or
// a refactor moves the selector the row points at. Both are checked here, and
// the checks are shown to fail on a planted drift.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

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

const expired = { ...allowlist.entries[0], expires: '2020-01-01' };
assert.equal(expired.expires > today, false,
  'an expired row must not satisfy the expiry check');

console.log(`PASS slop allowlist: ${allowlist.entries.length} suppressions and ${allowlist.notSuppressible.length} preservation constraints still match STYLE.md and the tree, none expired, 3 falsifiers bite`);
