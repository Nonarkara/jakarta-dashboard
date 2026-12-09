// slop-ratchet — a NEW S1 design finding fails the gate.
//
// slop-check.mjs exits nonzero on S0 only. Before December 2026 an S1 was "a
// prompt to investigate", and 30 of them sat open for weeks: nobody
// investigated, and a new one just moved the count from 30 to 31. This closes
// that door without a score or a quota. A finding passes the moment someone
// either fixes it or chooses it: names it in STYLE.md "Allow" and adds the
// matching row (with an expiry) to slop-allowlist.json, which moves it from
// `findings` to `suppressed`.
//
// So the rule is simply: after suppression, `findings` holds no S1.
// S0 is already fatal in slop-check itself; it is reported here too so one
// message names everything that is wrong.
//
// Usage: node scripts/slop-ratchet.mjs [path/to/findings.json]
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const file = process.argv[2] || path.join(ROOT, 'out', 'slop', 'findings.json');

let packet;
try {
  packet = JSON.parse(readFileSync(file, 'utf8'));
} catch (error) {
  console.error(`slop-ratchet: cannot read ${file}: ${error.message}`);
  console.error('Run `node scripts/slop-check.mjs` first.');
  process.exit(2);
}

const open = (packet.findings || []).filter((f) => f.severity === 'S0' || f.severity === 'S1');
if (open.length === 0) {
  console.log(`PASS slop-ratchet: no open S0 or S1 finding (${(packet.suppressed || []).length} chosen in STYLE.md)`);
  process.exit(0);
}

console.error(`FAIL slop-ratchet: ${open.length} open design finding(s).`);
for (const f of open) {
  console.error(`  ${f.pattern} ${f.severity} ${f.route ?? ''} @${f.viewport ?? '?'} ${f.selector ?? ''}`);
  if (f.evidence) console.error(`    evidence: ${JSON.stringify(f.evidence)}`);
}
console.error('Fix it, or name the choice in STYLE.md Allow and add the matching');
console.error('slop-allowlist.json row with an expiry. No scores: a chosen finding passes.');
process.exit(1);
