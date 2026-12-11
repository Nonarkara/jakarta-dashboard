// check-review-receipt — the release refuses UI that no second agent has looked at.
//
// "Builder is not auditor" was the one design law with no enforcement: prose in
// AGENTS.md rule 10, and nothing checked it. This is the check. It runs in
// scripts/deploy-live.sh after the gate and before the stamp. It is a RELEASE
// check, not a gate step: CI must stay green on branches nobody has reviewed yet.
//
// The receipt is design/review-receipt.json, written by the auditor after the
// independent audit in docs/PLAN-2026-12-09.md §7. It names a UI fingerprint:
// a hash of the first-party pages, styles and browser modules under public/.
// Only cache-busters and the two build constants written by the release script
// are normalized. A JavaScript-only behavior edit needs a fresh review.
//
// Refused when: no receipt; fingerprint stale; verdict is not PASS; auditor is
// missing, equals the receipt's builder, or equals the Agent: trailer of the
// newest non-stamp commit that touched the UI files.
//
// Usage: node scripts/check-review-receipt.mjs              (check; exit 1 on refusal)
//        node scripts/check-review-receipt.mjs --fingerprint (print the current one)
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));

const UI_FILE = /\.(css|html|js|mjs)$/;
const CACHE_BUSTER = /\?v=jakarta-atlas-\d{8}-\d+-[a-f\d]{7,40}/g;
const BUILD_CONSTANTS = {
  'app.js': /^const ATLAS_BUILD_TAG = "jakarta-atlas-\d{8}-\d+-[a-f\d]{7,40}";$/m,
  'dashboard.js': /^const DASHBOARD_BUILD = 'jakarta-atlas-\d{8}-\d+-[a-f\d]{7,40}';$/m,
};

export function uiFingerprint(root = ROOT) {
  const dir = path.join(root, 'public');
  const hash = createHash('sha256');
  for (const name of readdirSync(dir).filter(name => UI_FILE.test(name)).sort()) {
    let text = readFileSync(path.join(dir, name), 'utf8');
    if (name.endsWith('.html')) text = text.replace(CACHE_BUSTER, '?v=BUILD');
    if (BUILD_CONSTANTS[name]) text = text.replace(BUILD_CONSTANTS[name], 'const RELEASE_BUILD_STAMP;');
    hash.update(name).update('\0').update(text).update('\0');
  }
  return hash.digest('hex');
}

/** The Agent: trailer of the newest commit that changed the UI, ignoring release stamps. */
export function lastUiAgent(root = ROOT) {
  try {
    const out = execFileSync('git', ['log', '-20', '--format=%s%x1f%(trailers:key=Agent,valueonly,separator=%x2c)%x1e', '--',
      'public/*.css', 'public/*.html', 'public/*.js', 'public/*.mjs'], { cwd: root, encoding: 'utf8' });
    for (const row of out.split('\x1e')) {
      const [subject, agent] = row.trim().split('\x1f');
      if (!subject || subject.startsWith('chore: stamp build')) continue;
      return (agent || '').trim();
    }
  } catch { /* not a git checkout (fixture): no trailer to compare */ }
  return '';
}

/** Pure decision, so the fixture test can drive every refusal. */
export function judge(receipt, { fingerprint, lastAgent = '' }) {
  if (!receipt) return 'no design/review-receipt.json';
  if (receipt.uiFingerprint !== fingerprint) return `stale: receipt reviewed ${String(receipt.uiFingerprint).slice(0, 12)}, the UI is now ${fingerprint.slice(0, 12)}`;
  if (receipt.verdict !== 'PASS') return `verdict is ${receipt.verdict}, not PASS`;
  const auditor = String(receipt.auditor || '').trim().toLowerCase();
  if (!auditor) return 'no auditor named';
  const builder = String(receipt.builder || '').trim().toLowerCase();
  if (!builder) return 'no builder named';
  if (auditor === builder) return 'auditor is the builder';
  if (lastAgent && auditor === lastAgent.toLowerCase()) return `auditor ${receipt.auditor} also wrote the newest UI commit`;
  return null;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const fingerprint = uiFingerprint();
  if (process.argv.includes('--fingerprint')) {
    console.log(fingerprint);
    process.exit(0);
  }
  const file = path.join(ROOT, 'design', 'review-receipt.json');
  const receipt = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : null;
  const refusal = judge(receipt, { fingerprint, lastAgent: lastUiAgent() });
  if (refusal) {
    console.error(`release refused: no independent review of this UI (${refusal}).`);
    console.error('A different agent audits the live candidate (docs/RELEASE-RUNBOOK.md, "Review receipt"),');
    console.error(`then writes design/review-receipt.json with uiFingerprint ${fingerprint}.`);
    process.exit(1);
  }
  console.log(`PASS review receipt: ${receipt.auditor} reviewed this UI (${fingerprint.slice(0, 12)}) on ${receipt.date}, verdict PASS`);
}
