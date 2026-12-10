import { workerModuleUrl } from './worker-test-module.mjs';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const source = readFileSync(new URL('../src/index.ts', import.meta.url), 'utf8');
const worker = (await import(workerModuleUrl)).default;
const originalFetch = globalThis.fetch, originalCaches = globalThis.caches;
const stamp = new Date(Math.floor(Date.now() / 3600000) * 3600000).toISOString().slice(0, 16);
let air = [];
let head = { size: 1000, httpEtag: '"atlas"' }, reads = 0;
const areas = JSON.parse(readFileSync(new URL('../public/jakarta-areas.json', import.meta.url), 'utf8'));
const env = {
  ASSETS: { fetch: async () => Response.json(areas) },
  JAKARTA_TILES: { head: async () => head, get: async (_key, options) => { reads++; return { body: new Uint8Array(options?.range?.length ?? 1000), size: 1000 }; } },
};
globalThis.caches = { default: { match: async () => null, put: async () => {} } };
globalThis.fetch = async url => {
  const host = new URL(url).hostname;
  if (host === 'air-quality-api.open-meteo.com') return Response.json(air);
  return new Response(null, { status: 503 });
};
const request = (path, options) => worker.fetch(new Request('https://atlas.test' + path, options), env);
try {
  for (const path of ['/api/atlas/areas', '/api/atlas/buildings']) {
    for (const bbox of ['bad', '107,-6,106,-7', '106,,107,-6', '106,-7,107,100']) assert.equal((await request(path + '?bbox=' + bbox)).status, 400);
  }
  { const d = await (await request('/api/atlas/districts')).json(); assert.equal(d.count, 5); assert.ok(d.districts.every(x => !('centroid' in x) && !('lat' in x) && !('lng' in x)), 'districts publish names, never an administrative centroid'); }
  for (const query of ['lng=106.8oops&lat=-6.2', 'lng=&lat=', 'lng=106.8&lat=-6.2no']) assert.equal((await request('/api/atlas/at-this-point?' + query)).status, 400);
  // Elevation: only a bounded, real PNG is relabelled image/png and cached.
  {
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13]);
    const before = globalThis.fetch;
    for (const [body, status] of [[png, 200], [new TextEncoder().encode('<html>error</html>'), 502], [(() => { const big = new Uint8Array(2_000_001); big.set(png); return big; })(), 502]]) {
      globalThis.fetch = async (u) => (String(u).includes('elevation-tiles-prod') ? new Response(body) : before(u));
      const r = await request('/api/ground-elevation?z=13&x=6527&y=4237');
      assert.equal(r.status, status, 'elevation tile of ' + body.length + ' bytes');
      if (status === 200) assert.equal(new Uint8Array(await r.arrayBuffer())[1], 0x50, 'the PNG bytes are served');
    }
    globalThis.fetch = before;
  }
  const outside = await request('/api/atlas/at-this-point?lng=106.7&lat=10.78');
  assert.equal(outside.status, 400); assert.equal((await outside.json()).error, 'out_of_jakarta_bbox');

  // Air quality comes straight from Open-Meteo; invalid rows never become zero AQI.
  air = [null, { latitude: -6.12, longitude: 106.88, current_units: { us_aqi: 'USAQI' }, current: { time: stamp, us_aqi: null } }];
  { const r = await request('/api/atlas/air-quality'); assert.equal(r.status, 503, 'invalid data never becomes zero AQI'); const b = await r.json(); assert.equal(b.source, 'CAMS / Open-Meteo', 'the outage names its source'); assert.ok(b.tier && b.checkedAt, 'the outage carries tier and age'); }
  air = [-6.18, -6.12, -6.17, -6.27, -6.23].map((lat, i) => ({ latitude: lat, longitude: [106.83, 106.88, 106.75, 106.81, 106.90][i],
    utc_offset_seconds: 0, current_units: { pm2_5: 'µg/m³', pm10: 'µg/m³', us_aqi: 'USAQI' }, current: { time: stamp, pm2_5: 20, pm10: 30, us_aqi: i === 1 ? 160 : 0 } }));
  let rows = await (await request('/api/atlas/air-quality')).json();
  assert.equal(rows.length, 5); assert.equal(rows[0].aqi, 0, 'zero AQI is valid data'); assert.equal(rows[1].category, 'Unhealthy');
  air.forEach(row => { row.utc_offset_seconds = 25200; });
  assert.equal((await request('/api/atlas/air-quality')).status, 503, 'non-UTC data rejected');
  air.forEach(row => { row.utc_offset_seconds = 0; row.latitude += 0.4; });
  assert.equal((await request('/api/atlas/air-quality')).status, 503, 'wrong model location rejected');
  air.forEach(row => { row.latitude -= 0.4; });
  air.forEach(row => { row.current.time = '2020-01-01T00:00'; });
  assert.equal((await request('/api/atlas/air-quality')).status, 503, 'stale model time is not current air');

  const here = await (await request('/api/atlas/at-this-point?lng=106.8205&lat=-6.2060')).json();
  assert.equal(here.nearestArea.id, 'sudirman-thamrin');
  assert.equal(here.nearestModelSample.id, 'pusat');
  assert.equal(here.nearestModelSample.available, false, 'weather outage is reported, not filled');

  for (const retired of ['/api/risk', '/api/traffic', '/api/atlas/transit', '/api/atlas/scoreboard', '/api/atlas/city-events']) {
    const r = await request(retired);
    assert.notEqual(r.headers.get('content-type'), 'application/json; charset=utf-8', retired + ' must not invent a feed');
  }

  let response = await request('/jakarta-buildings.pmtiles', { method: 'HEAD' });
  assert.equal(response.status, 200); assert.equal(reads, 0); assert.equal(await response.text(), '');
  response = await request('/jakarta-buildings.pmtiles', { headers: { range: 'bytes=995-1100' } });
  assert.equal(response.status, 206); assert.equal(response.headers.get('content-range'), 'bytes 995-999/1000');
  assert.equal((await response.arrayBuffer()).byteLength, 5);
  response = await request('/jakarta-buildings.pmtiles', { headers: { range: 'bytes=1000-' } });
  assert.equal(response.status, 416); assert.equal(response.headers.get('content-range'), 'bytes */1000');
  response = await request('/jakarta-buildings.pmtiles', { headers: { range: 'bytes=-10' } });
  assert.equal(response.headers.get('content-range'), 'bytes 990-999/1000');
  assert.equal(response.headers.get('x-jktx-source'), 'R2 jakarta-tiles/buildings/jakarta-v1.pmtiles');
  head = null;
  response = await request('/api/health');
  assert.equal(response.status, 503); assert.equal((await response.json()).ok, false);
  assert.equal(response.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(response.headers.get('strict-transport-security'), 'max-age=31536000');
  assert.match(response.headers.get('content-security-policy'), /frame-ancestors 'self'/);
  assert.equal((await request('/api/atlas/areas', { method: 'POST' })).status, 405);
} finally { globalThis.fetch = originalFetch; globalThis.caches = originalCaches; }

// Release identity: one version, stated the same way everywhere it is shown.
{
  const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
  assert.match(pkg.version, /^\d+\.\d+\.\d+$/, 'package.json carries a release version');
  assert.equal(source.match(/const ATLAS_VERSION = "([^"]+)"/)[1], pkg.version, 'the Worker reports the released version');
  globalThis.caches = { default: { match: async () => null, put: async () => {} } };
  const health = await worker.fetch(new Request('https://atlas.test/api/health'), { JAKARTA_TILES: { head: async () => null } });
  assert.equal((await health.json()).version, pkg.version, '/api/health reports the released version');
  globalThis.caches = originalCaches;
  const dashboard = readFileSync(new URL('../public/dashboard.js', import.meta.url), 'utf8');
  assert.equal(dashboard.match(/const DASHBOARD_VERSION = '([^']+)'/)[1], pkg.version, 'the footer shows the released version');
  assert.match(dashboard, /'v'\s*\+\s*DASHBOARD_VERSION\s*\+\s*' · '\s*\+\s*DASHBOARD_BUILD/, 'the footer keeps the build tag beside the version');
  for (const [file, marker] of [['../public/dashboard.html', 'For Kiki Yunita · Jakarta Investment Agency'], ['../public/index.html', 'For Kiki Yunita · Jakarta Investment Agency'], ['../public/translations.js', '"For Kiki Yunita · Jakarta Investment Agency": "Untuk Kiki Yunita · Jakarta Investment Agency"'], ['../README.md', 'Dedicated to **Kiki Yunita**'], ['../public/dashboard.html', 'A gift to Jakarta from depa · Smart City Thailand Office · ASCN'], ['../public/index.html', 'A gift to our friends in Jakarta from depa Thailand · Smart City Thailand Office · ASEAN Smart Cities Network'], ['../README.md', 'A gift to our friends in Jakarta from depa Thailand']])
    assert.ok(readFileSync(new URL(file, import.meta.url), 'utf8').includes(marker), 'dedication present in ' + file);
}

// A hand `wrangler deploy` must be refused; only the release script sets the gate.
{
  const toml = readFileSync(new URL('../wrangler.toml', import.meta.url), 'utf8');
  const script = readFileSync(new URL('../scripts/deploy-live.sh', import.meta.url), 'utf8');
  assert.match(toml, /^\[build\]\s*\ncommand = "node scripts\/require-release-gate\.mjs"/m, 'wrangler.toml must run the release-gate guard');
  assert.match(script, /RELEASE_GATE=1 npx wrangler deploy/, 'only deploy-live.sh sets RELEASE_GATE');
  const { spawnSync } = await import('node:child_process');
  const run = env => spawnSync('node', [new URL('./require-release-gate.mjs', import.meta.url).pathname], { env, encoding: 'utf8' });
  assert.notEqual(run({ PATH: process.env.PATH }).status, 0, 'a hand deploy is refused');
  assert.equal(run({ PATH: process.env.PATH, npm_lifecycle_event: 'dev' }).status, 0, 'npm run dev can build locally');
  assert.equal(run({ PATH: process.env.PATH, RELEASE_GATE: '1' }).status, 0, 'the release script is allowed');
}

console.log('PASS release contract: input validation, bbox, air-quality truth, nearest-sample honesty, retired feeds, HEAD, Range, health, headers, release identity and dedication');
