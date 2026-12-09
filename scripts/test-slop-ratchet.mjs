// The ratchet's own falsifier: a gate that has never failed protects nothing.
// A clean packet passes; one planted S1 fails; a suppressed S1 passes (it was
// chosen in STYLE.md); a missing packet is not a pass.
import assert from 'node:assert/strict';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const TMP = path.join(ROOT, 'out', 'slop-ratchet-fixtures');
rmSync(TMP, { recursive: true, force: true });
mkdirSync(TMP, { recursive: true });

const run = (name, packet) => {
  const file = path.join(TMP, `${name}.json`);
  if (packet) writeFileSync(file, JSON.stringify(packet));
  return spawnSync(process.execPath, [path.join(ROOT, 'scripts', 'slop-ratchet.mjs'), file], { encoding: 'utf8' }).status;
};

const s1 = { pattern: 'AX-02', severity: 'S1', route: '/', viewport: 390, selector: 'button.tiny', evidence: { h: 16 } };

assert.equal(run('clean', { findings: [], suppressed: [], advisory: [] }), 0, 'a clean packet passes');
assert.equal(run('planted', { findings: [s1], suppressed: [] }), 1, 'one open S1 must fail');
assert.equal(run('chosen', { findings: [], suppressed: [s1] }), 0, 'an S1 chosen in STYLE.md passes');
assert.equal(run('advisory-only', { findings: [], advisory: [{ ...s1, severity: 'S2' }] }), 0, 'advisories do not gate');
assert.notEqual(run('missing', null), 0, 'a missing packet is not a pass');

rmSync(TMP, { recursive: true, force: true });
console.log('PASS slop-ratchet falsifier: clean passes, a planted S1 fails, a chosen S1 passes, a missing packet fails');
