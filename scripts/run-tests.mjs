#!/usr/bin/env node
// Sequential test runner replacing the shell chain in package.json.
// Runs every check in the exact order, stops on the first failure, and reports
// per-suite durations plus the five slowest suites.
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const TEST_COMMANDS = [
  'node scripts/test-release-contract.mjs',
  'node scripts/test-smoke-atlas-range.mjs',
  'node scripts/test-client-contract.mjs',
  'node scripts/test-dashboard-boot.mjs',
  'node scripts/test-safe-href.mjs',
  'node scripts/test-theme-contract.mjs',
  'node scripts/test-environment-contract.mjs',
  'node scripts/test-i18n-contract.mjs',
  'node scripts/test-browser-forecast.mjs',
  'node scripts/test-jakarta-contract.mjs',
  'node scripts/test-localized-design.mjs',
  'node scripts/test-popup-contract.mjs',
  'node scripts/test-building-filter.mjs',
  'node scripts/test-official-data.mjs',
  'node scripts/test-flood-network.mjs',
  'node scripts/test-insight-views.mjs',
  'node scripts/test-insight-runtime.mjs',
  'node scripts/test-research-paper.mjs',
  'node scripts/test-water-traffic.mjs',
  'node scripts/test-water-recovery.mjs',
  'node scripts/test-lens-evidence.mjs',
  'node scripts/test-panel-readiness.mjs',
  'node scripts/test-live-audit-ready.mjs',
  'node scripts/mutate-panel-readiness.mjs',
  'node scripts/test-mutation-fixture.mjs',
  'node scripts/mutate-lens-evidence.mjs',
  'node scripts/test-refusal.mjs',
  'node scripts/mutate-refusal.mjs',
  'node scripts/test-source-status.mjs',
  'node scripts/test-ground-elevation.mjs',
  'node scripts/test-chrome-verdict.mjs',
  'node scripts/test-chrome-census.mjs',
  'node scripts/test-ciliwung-route.mjs',
  'node scripts/test-air-timeline.mjs',
  'node scripts/test-fires-air-forecast.mjs',
  'node scripts/test-source-catalog.mjs',
  'node scripts/test-release-snapshot.mjs',
  'node scripts/test-release-recovery.mjs',
  'node scripts/test-place-context.mjs',
  'node scripts/test-city-tools.mjs',
  'node scripts/test-official-networks.mjs',
  'node scripts/test-official-drainage.mjs',
  'node scripts/test-phone-menu-overflow.mjs',
  'node scripts/test-coastal.mjs',
  'node scripts/test-worldcover-reference.mjs',
  'node scripts/test-water-context.mjs',
  'node scripts/test-wind-field.mjs',
  'node scripts/test-green-space.mjs',
  'node scripts/test-synoptic.mjs',
  'node scripts/test-haze-transport.mjs',
  'node scripts/test-flow-canvas.mjs',
  'node scripts/test-research-page.mjs',
  'node scripts/test-rate-limit.mjs',
  'node scripts/test-worker-bundle.mjs',
  'node scripts/test-single-flight.mjs',
  'node scripts/test-temporal-admission.mjs',
  'node scripts/test-spatial-reasons.mjs',
  'node scripts/mutate-spatial-reasons.mjs',
  'npm run audit:design',
  'node scripts/mutate-anti-slop.mjs',
  'node scripts/test-slop-allowlist.mjs',
  'node scripts/test-slop-ratchet.mjs',
  'node scripts/test-review-receipt.mjs',
  'node scripts/test-open-session.mjs',
  'node scripts/test-haze-evidence.mjs',
  'node scripts/test-polder-budget.mjs',
  'node scripts/test-polder-preparedness.mjs',
  'node scripts/test-polder-preparedness-runtime.mjs',
];

const timings = [];
for (let i = 0; i < TEST_COMMANDS.length; i++) {
  const cmd = TEST_COMMANDS[i];
  const label = cmd.replace(/^node scripts\//, '');
  const started = performance.now();
  const res = spawnSync(cmd, { cwd: ROOT, shell: true, stdio: 'inherit' });
  const seconds = (performance.now() - started) / 1000;
  timings.push({ label, seconds });
  console.log(`[${i + 1}/${TEST_COMMANDS.length}] ${label} (${seconds.toFixed(2)}s)`);
  if (res.status !== 0) {
    console.error(`FAIL at [${i + 1}/${TEST_COMMANDS.length}] ${cmd} (exit ${res.status ?? 1})`);
    process.exit(res.status || 1);
  }
}

const slowest = [...timings].sort((a, b) => b.seconds - a.seconds).slice(0, 5);
console.log('\nSlowest 5 suites:');
for (const entry of slowest) {
  console.log(`  ${entry.seconds.toFixed(2)}s  ${entry.label}`);
}
