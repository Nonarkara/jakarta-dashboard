// The single-flight cache exists five times in src/, and it cannot be
// consolidated: coastal.ts and hydrology.ts are transpiled ALONE into data:
// URLs by their test harnesses (a relative import is unresolvable there), and
// haze.js and jakarta.js are imported directly by Node (only the .ts shared
// module exists on disk). The duplication is load-bearing.
//
// Load-bearing duplication is only safe if it cannot drift, so this file holds
// all five implementations to one behavioural contract, and kills mutants of
// each to prove the contract bites.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';

const ROOT = new URL('../', import.meta.url);

/** Pull the inline implementation out of a source file, types stripped. */
function extract(relPath) {
  const raw = readFileSync(new URL(relPath, ROOT), 'utf8');
  const match = raw.match(/const inFlight[\s\S]*?\n}\n/);
  assert.ok(match, `${relPath} still carries an inline single-flight block`);
  let code = match[0];
  if (relPath.endsWith('.ts')) {
    code = ts.transpileModule(code, {
      compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
    }).outputText;
  }
  return code + '\nexport { singleFlight };\n';
}

async function load(code) {
  const url = 'data:text/javascript;base64,' + Buffer.from(code).toString('base64');
  return import(url);
}

/**
 * One battery, run against every implementation. Returns a plain record so
 * implementations can be compared for equality rather than judged one by one.
 */
async function battery(singleFlight) {
  const seen = {};
  let calls = 0;
  const fetcher = async (value) => { calls += 1; await new Promise((r) => setTimeout(r, 5)); return value; };

  // 1. Concurrent callers for one key share a single upstream fetch.
  calls = 0;
  const first = singleFlight('dedupe', () => fetcher('a'));
  const rest = [2, 3, 4, 5].map(() => singleFlight('dedupe', () => fetcher('a')));
  const values = await Promise.all([first, ...rest]);
  seen.dedupeCalls = calls;
  seen.dedupeValues = values.join(',');
  // Not `first === rest[0]`: an async function always returns a fresh promise,
  // so promise identity is unobservable here. One upstream call is the claim.

  // 2. A settled key is released, so the next caller fetches again.
  calls = 0;
  await singleFlight('settle', () => fetcher('b'));
  await singleFlight('settle', () => fetcher('b'));
  seen.settleCalls = calls;

  // 3. A rejected fetch is released too — a failure must not become a
  //    permanent cached answer.
  calls = 0;
  await singleFlight('reject', async () => { calls += 1; throw new Error('upstream refused'); })
    .then(() => { seen.rejectThrew = false; }, () => { seen.rejectThrew = true; });
  const afterReject = await singleFlight('reject', () => fetcher('recovered'));
  seen.rejectCalls = calls;
  seen.rejectRecovered = afterReject;

  // 4. Distinct keys never share work.
  calls = 0;
  await Promise.all([
    singleFlight('k1', () => fetcher('x')),
    singleFlight('k2', () => fetcher('y')),
  ]);
  seen.distinctCalls = calls;

  return seen;
}

const EXPECTED = {
  dedupeCalls: 1,
  dedupeValues: 'a,a,a,a,a',
  settleCalls: 2,
  rejectThrew: true,
  rejectCalls: 2,
  rejectRecovered: 'recovered',
  distinctCalls: 2,
};

/** A mutant must break the battery; if it does not, the battery is decoration. */
const MUTANTS = [
  {
    name: 'never releases a settled key',
    apply: (code) => code.replace(/\.finally\(\s*\(\)\s*=>\s*inFlight\.delete\(key\)\s*\)/, ''),
  },
  {
    name: 'ignores an in-flight caller',
    // TypeScript reformats `if (existing) return existing;` onto two lines, so
    // the pattern has to tolerate the break — a mutant that matches nothing
    // proves nothing, and the changed-nothing assert below is what caught it.
    apply: (code) => code.replace(/if \(existing\)\s*return existing[^;]*;/, ''),
  },
  {
    name: 'caches a rejection forever',
    apply: (code) => code
      .replace(/const promise = fetcher\(\)/, 'const promise = Promise.resolve().then(fetcher)')
      .replace(/\.finally\(\s*\(\)\s*=>\s*inFlight\.delete\(key\)\s*\)/, ''),
  },
];

const IMPLEMENTATIONS = [
  { name: 'src/jakarta.js (inline)', source: () => extract('src/jakarta.js'), mutants: MUTANTS },
  { name: 'src/haze.js (inline)', source: () => extract('src/haze.js'), mutants: MUTANTS },
  { name: 'src/hydrology.ts (inline)', source: () => extract('src/hydrology.ts'), mutants: MUTANTS },
  { name: 'src/coastal.ts (inline)', source: () => extract('src/coastal.ts'), mutants: MUTANTS },
  {
    name: 'src/cache-single-flight.ts (shared)',
    source: () => readFileSync(new URL('src/cache-single-flight.ts', ROOT), 'utf8'),
    mutants: [
      {
        name: 'never releases a settled key',
        apply: (code) => code.replace(/\.finally\(\(\) => \{\s*inFlight\.delete\(key\);\s*\}\)/, ''),
      },
      {
        name: 'ignores an in-flight caller',
        apply: (code) => code.replace(/if \(existing\) \{\s*return existing as Promise<T>;\s*\}/, ''),
      },
    ],
  },
];

const transpile = (code) => ts.transpileModule(code, {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
}).outputText;

/** The shared module exposes a factory; the inline copies expose the function. */
async function toSingleFlight(name, code) {
  const module = await load(name.includes('shared') ? transpile(code) : code);
  return name.includes('shared') ? module.createSingleFlightCache().cached : module.singleFlight;
}

let kills = 0;
for (const impl of IMPLEMENTATIONS) {
  const code = impl.source();
  const observed = await battery(await toSingleFlight(impl.name, code));
  assert.deepEqual(observed, EXPECTED, `${impl.name} matches the single-flight contract`);

  for (const mutant of impl.mutants) {
    const mutated = mutant.apply(code);
    assert.notEqual(mutated, code, `${impl.name}: mutant "${mutant.name}" changed nothing`);
    let died = false;
    try {
      const observedMutant = await battery(await toSingleFlight(impl.name, mutated));
      died = JSON.stringify(observedMutant) !== JSON.stringify(EXPECTED);
    } catch { died = true; }
    assert.ok(died, `${impl.name}: mutant "${mutant.name}" survived — the battery does not bite`);
    kills += 1;
  }
}

// The factory promises an instance. A module-level map made every cache share
// one map, so two caches keyed alike deduped each other and one clear() dropped
// the other's in-flight work. This is a separate falsifier from the battery:
// the battery drives one cache and cannot see cross-instance sharing.
async function isolationHolds(module) {
  const cacheA = module.createSingleFlightCache();
  const cacheB = module.createSingleFlightCache();
  let aCalls = 0;
  let bCalls = 0;
  await Promise.all([
    cacheA.cached('same-key', async () => { aCalls += 1; return 'from-a'; }),
    cacheB.cached('same-key', async () => { bCalls += 1; return 'from-b'; }),
  ]);
  if (aCalls !== 1 || bCalls !== 1) return false;
  cacheA.clear();
  return cacheB.inFlight('same-key') === 0;
}

const sharedSource = readFileSync(new URL('src/cache-single-flight.ts', ROOT), 'utf8');
assert.ok(await isolationHolds(await load(transpile(sharedSource))), 'two caches are independent');

// Falsifier: hoist the map back to module scope — the shipped defect — and the
// same check must fail.
const hoisted = sharedSource
  .replace(/const inFlight = new Map<string, Promise<unknown>>\(\);\n(\s*)return \{/, 'return {')
  .replace(/^export function createSingleFlightCache/m, 'const inFlight = new Map();\nexport function createSingleFlightCache');
assert.notEqual(hoisted, sharedSource, 'the hoisted-map mutant changed nothing');
assert.equal(await isolationHolds(await load(transpile(hoisted))), false,
  'the hoisted-map mutant survived — the isolation check does not bite');

console.log(`PASS single-flight: five implementations, one contract, ${kills} mutants killed, and the factory keeps its instance promise`);
