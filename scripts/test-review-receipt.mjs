// Falsifier for check-review-receipt: every refusal must actually refuse, and
// the release's own `?v=` stamp must not change the fingerprint.
import assert from 'node:assert/strict';
import { isBrowserTransportError } from './is-browser-transport-error.mjs';
import { cpSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { judge, uiFingerprint } from './check-review-receipt.mjs';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const fp = 'a'.repeat(64);
const good = { uiFingerprint: fp, verdict: 'PASS', auditor: 'sonnet-5.5', builder: 'opus-5.5', date: '2026-12-09' };

assert.equal(judge(good, { fingerprint: fp }), null, 'a fresh PASS by a different agent is accepted');
assert.match(judge(null, { fingerprint: fp }), /no design\/review-receipt/, 'no receipt is refused');
assert.match(judge(good, { fingerprint: 'b'.repeat(64) }), /stale/, 'a stale fingerprint is refused');
assert.match(judge({ ...good, verdict: 'REVISE' }, { fingerprint: fp }), /not PASS/, 'REVISE is refused');
assert.match(judge({ ...good, auditor: 'Opus-5.5 ' }, { fingerprint: fp }), /auditor is the builder/, 'self-review is refused');
assert.match(judge({ ...good, builder: '' }, { fingerprint: fp }), /no builder/, 'review names the builder');
assert.match(judge({ ...good, auditor: '' }, { fingerprint: fp }), /no auditor/, 'an anonymous review is refused');
assert.match(judge(good, { fingerprint: fp, lastAgent: 'Sonnet-5.5' }), /also wrote the newest UI commit/,
  'an auditor who wrote the newest UI commit is refused');

// The stamp rewrites ?v= in every page; that must not invalidate a review.
const dir = mkdtempSync(path.join(tmpdir(), 'receipt-'));
cpSync(path.join(ROOT, 'public'), path.join(dir, 'public'), {
  recursive: true,
  filter: (src) => !/\.(geojson|json|png|jpg|woff2?|bin|pbf)$/.test(src),
});
const before = uiFingerprint(dir);
for (const name of readdirSync(path.join(dir, 'public')).filter(f => /\.(html|js)$/.test(f))) {
  const p = path.join(dir, 'public', name);
  writeFileSync(p, readFileSync(p, 'utf8').replace(/jakarta-atlas-\d{8}-\d+-[a-f\d]{7,40}/g, 'jakarta-atlas-29991231-1-fffffff'));
}
assert.equal(uiFingerprint(dir), before, 'restamping cache-busters and build constants leaves the fingerprint unchanged');
const client = path.join(dir, 'public', 'dashboard.js');
const original = readFileSync(client, 'utf8');
writeFileSync(client, original + '\nwindow.extraControl = true;');
assert.notEqual(uiFingerprint(dir), before, 'a JavaScript-only UI change invalidates the receipt');
writeFileSync(client, original);
const css = path.join(dir, 'public', 'dashboard.css');
writeFileSync(css, readFileSync(css, 'utf8') + '\n.x{color:red}');
assert.notEqual(uiFingerprint(dir), before, 'a real stylesheet change does change the fingerprint');
rmSync(dir, { recursive: true, force: true });

assert.equal(isBrowserTransportError('page.goto: Target page, context or browser has been closed'), true);
assert.equal(isBrowserTransportError('FATAL: no Chrome at http://127.0.0.1:9656 and it would not start. The audit cannot run.'), true);
assert.equal(isBrowserTransportError('Error: route identity mismatch\npage.goto: Target page, context or browser has been closed'), false);
assert.equal(isBrowserTransportError('page.waitForFunction: Timeout 30000ms exceeded.'), false);
assert.equal(isBrowserTransportError('AssertionError: button missing\npage.goto: Target page, context or browser has been closed'), false);
assert.equal(isBrowserTransportError('  FAIL missing evidence\npage.goto: Target page, context or browser has been closed'), false);
console.log('PASS review receipt: stale, REVISE, self-review, anonymous and newest-committer reviews are refused; the stamp does not invalidate a review');
