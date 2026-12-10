// A link built from upstream data must be http(s). esc() stops markup
// injection but not a javascript: URL, so every data-built href goes through
// safeHref (dashboard.js for the dashboard scripts, app.js for the atlas).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = (f) => readFileSync(new URL('../public/' + f, import.meta.url), 'utf8');

const dash = read('dashboard.js').match(/const safeHref=[^\n]*/)?.[0];
const atlas = read('app.js').match(/function safeHref\(value\) \{[\s\S]*?\n\}/)?.[0];
assert.ok(dash && atlas, 'both safeHref helpers exist');
for (const src of [dash.replace('const safeHref=', 'return '), atlas + '\nreturn safeHref;']) {
  const f = new Function(src)();
  assert.ok(f('https://bmkg.go.id/x'), 'https passes');
  assert.ok(f(' http://a.b/c '), 'http passes, trimmed');
  for (const bad of ['javascript:alert(1)', 'javascript://%0Aalert(1)', 'JaVaScRiPt:alert(1)', 'data:text/html,x', '//evil.example', '/relative', 'https://a.b/"onmouseover=x', '', null, undefined, 42])
    assert.ok(!f(bad), 'rejects ' + String(bad));
}

// No data-built href may bypass the helper: the href value must be a
// constant, or come through safeHref.
for (const f of ['dashboard.js', 'flood-data.js', 'official-data.js', 'app.js']) {
  for (const m of read(f).matchAll(/href="'\s*\+\s*([^+]+?)\s*\+\s*'"/g)) {
    const expr = m[1];
    const ok = /safeHref\(/.test(expr) || /^r\[1\]$/.test(expr); // r[1]: the constant source ledger in dashboard.js
    assert.ok(ok, `${f}: href built from ${expr} without safeHref`);
  }
}
// DOM assignments from data go through the same check (app.js waterScenario,
// polder-budget.js publisher URLs).
assert.match(read('app.js'), /if\(safeHref\(waterScenario\.sourceUrl\)\)link\.href=safeHref\(waterScenario\.sourceUrl\)/, 'waterScenario link is checked');
{
  const src = read('polder-budget.js');
  const def = src.match(/const publisherHref=[^\n]*/)?.[0];
  assert.ok(def && /if\(!publisherHref\(url\)\)\{/.test(src), 'polder-budget links go through publisherHref');
  const ok = new Function(def.replace('const publisherHref=', 'return '))();
  for (const good of ['https://dsda.jakarta.go.id/x', '/data/jakarta-v1/polder-budget-context.json']) assert.ok(ok(good), 'allows ' + good);
  for (const bad of ['javascript:alert(1)', 'javascript://%0Aalert(1)', 'data:text/html,x', '//evil.example', '/\\evil', '/data/x"onclick=y', 'https://a.b/"onclick=x', 'https://a.b/c d', '', null, 7]) assert.ok(!ok(bad), 'rejects ' + String(bad));
}
// A rejected URL renders text, never href="" (a live link to this page).
assert.doesNotMatch(read('app.js'), /<a href="' \+ escapeHtml\(safeHref\(product\.sourceUrl\)\) \+ '"[^']*'\) \+ '/, 'no unconditional source anchor');
assert.match(read('app.js'), /safeHref\(product\.sourceUrl\) \? '<a href=/, 'source anchor only when the URL passes');
assert.match(read('app.js'), /!safeHref\(product\.legendUrl\) \? '' :/, 'legend anchor only when the URL passes');
console.log('PASS every data-built link is http(s) only');
