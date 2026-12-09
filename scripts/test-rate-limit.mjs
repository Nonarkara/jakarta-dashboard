import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';

const source = readFileSync(new URL('../src/rate-limit.ts', import.meta.url), 'utf8');

/**
 * Run the guard against a version of the module. The same assertions must
 * pass on the shipped source and FAIL on every mutant, or the guard is
 * decoration.
 */
async function run(text, label) {
  const compiled = ts.transpileModule(text, {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const url = 'data:text/javascript;base64,' + Buffer.from(compiled).toString('base64');
  const { checkRateLimit } = await import(url);

  const req = (ip) =>
    new Request('https://jakarta.nonarkara.org/api/atlas/environment', {
      headers: { 'cf-connecting-ip': ip },
    });
  const opts = { limit: 3, windowSeconds: 60, scope: 'api', burstAllowance: 0 };

  // Under the limit, a reader is served.
  for (let i = 0; i < 3; i++) {
    const v = await checkRateLimit(req('1.2.3.4'), undefined, opts);
    assert.equal(v.allowed, true, `${label}: request ${i + 1} of 3 is served`);
  }
  // Over it, the reader is told when to come back.
  const over = await checkRateLimit(req('1.2.3.4'), undefined, opts);
  assert.equal(over.allowed, false, `${label}: the fourth request is refused`);
  assert.ok(over.retryAfter > 0, `${label}: a refusal says when to come back`);
  assert.ok(over.retryAfter <= 60, `${label}: the retry hint is inside the window`);
  assert.equal(over.mode, 'isolate', `${label}: the fallback mechanism is named`);

  // One address cannot spend another address's limit.
  const other = await checkRateLimit(req('5.6.7.8'), undefined, opts);
  assert.equal(other.allowed, true, `${label}: another address is unaffected`);

  // The native binding, when present, decides.
  let consulted = 0;
  const native = {
    limit: async () => {
      consulted += 1;
      return { success: false };
    },
  };
  const nativeVerdict = await checkRateLimit(req('9.9.9.9'), { RATE_LIMITER: native }, opts);
  assert.equal(nativeVerdict.allowed, false, `${label}: the native binding decides`);
  assert.equal(nativeVerdict.mode, 'native', `${label}: the native mechanism is named`);
  assert.equal(consulted, 1, `${label}: the native binding was actually consulted`);

  // A fault in the limiter is not an outage in the publisher.
  const faulty = {
    limit: async () => {
      throw new Error('limiter unavailable');
    },
  };
  const served = await checkRateLimit(req('8.8.8.8'), { RATE_LIMITER: faulty }, opts);
  assert.equal(served.allowed, true, `${label}: a fault in the limiter does not block the data`);
  // ...but it is not a free pass: the per-isolate counter takes over.
  assert.equal(served.mode, 'isolate', `${label}: a faulty native limiter falls back to the isolate counter`);
  for (let i = 0; i < 2; i += 1) await checkRateLimit(req('8.8.8.8'), { RATE_LIMITER: faulty }, opts);
  const metered = await checkRateLimit(req('8.8.8.8'), { RATE_LIMITER: faulty }, opts);
  assert.equal(metered.allowed, false, `${label}: with the native limiter down, a flood is still refused`);

  // The window frees up.
  const now = Date.now();
  const realNow = Date.now;
  Date.now = () => now + 61_000;
  try {
    const after = await checkRateLimit(req('1.2.3.4'), undefined, opts);
    assert.equal(after.allowed, true, `${label}: the window frees up`);
  } finally {
    Date.now = realNow;
  }
}

await run(source, 'shipped');

const MUTANTS = [
  [
    'the limit stops limiting',
    source.replace('recent.length >= effectiveLimit', 'recent.length >= effectiveLimit * 1000'),
  ],
  [
    'the native binding is ignored',
    source.replace('if (env && env.RATE_LIMITER && typeof env.RATE_LIMITER.limit === "function")', 'if (false)'),
  ],
  [
    'a fault in the limiter blocks the data',
    source.replace('// below instead of being waved through unmetered.', '// x\n      return { allowed: false, retryAfter: 60, mode: "native", remaining: 0 };'),
  ],
  [
    'a fault in the limiter waves requests through',
    source.replace('// below instead of being waved through unmetered.', '// x\n      return { allowed: true, retryAfter: 0, mode: "native", remaining: effectiveLimit };'),
  ],
  [
    'the counter is never incremented',
    source.replace('recent.push(now);', ''),
  ],
];

let survived = 0;
for (const [name, mutant] of MUTANTS) {
  if (mutant === source) {
    console.error(`  ✗ ${name} — the mutation did not apply. The guard is not testing what it claims.`);
    survived += 1;
    continue;
  }
  try {
    await run(mutant, name);
    console.error(`  ✗ ${name} — the guard stayed green. It is decoration.`);
    survived += 1;
  } catch {
    console.log(`  · killed: ${name}`);
  }
}
if (survived) {
  console.error(`\nFAIL — ${survived} rate-limit mutant(s) survived.\n`);
  process.exit(1);
}

// Production Doctrine Law 2: the public API ships with the native limiter
// bound, not commented out. The binding is a real config block in
// wrangler.toml, read without its comments.
const toml = readFileSync(new URL('../wrangler.toml', import.meta.url), 'utf8').replace(/#.*$/gm, '');
const block = /\[\[ratelimits\]\]([\s\S]*?)(?=\n\[|$)/.exec(toml)?.[1] || '';
assert.match(block, /name\s*=\s*"RATE_LIMITER"/, 'wrangler.toml binds RATE_LIMITER');
assert.match(block, /namespace_id\s*=\s*"\d+"/, 'the binding names an integer namespace');
assert.match(block, /simple\s*=\s*\{\s*limit\s*=\s*\d+,\s*period\s*=\s*(10|60)\s*\}/, 'the limit uses a period Cloudflare accepts (10 or 60 s)');

console.log('PASS rate limit: native binding preferred, in-isolate fallback, a limiter fault never blocks the publisher, and every mutant is killed');
