#!/usr/bin/env node
// Smoke test for the live atlas. Runs after `wrangler deploy` and fails
// loudly if the bundle regresses on any of the things that have bitten us:
//
//   - the once("load") vs loaded() race (no PMTiles source registered)
//   - missing jkt-buildings layer after onMapReady
//   - missing postMsg ready handshake
//   - missing asset cache-buster on app.js / style.css
//
// Usage: ATLAS_BASE=https://jakarta-3d-atlas.drnon.workers.dev node scripts/smoke-atlas.mjs
// Exit code 0 = pass, 1 = fail.

import { strict as assert } from "node:assert";
import { setTimeout as delay } from "node:timers/promises";

const BASE = process.env.ATLAS_BASE || "https://jakarta.nonarkara.org";

const REQUEST_TIMEOUT_MS = 15_000;
const TRANSIENT_CODES = new Set(["ECONNRESET", "ETIMEDOUT", "EAI_AGAIN", "UND_ERR_CONNECT_TIMEOUT", "UND_ERR_SOCKET"]);

async function request(url, init, read) {
  for (let attempt = 1; ; attempt++) {
    try {
      // Consume the partial response inside the retry boundary: the socket
      // can disconnect after the headers arrive.
      const response = await fetch(url, { ...init, signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) });
      return await read(response);
    } catch (error) {
      const cause = error.cause ?? error;
      const transient = error.name === "TimeoutError" || TRANSIENT_CODES.has(cause.code);
      if (!transient || attempt === 3) throw error;
      console.warn(`  RETRY ${new URL(url).pathname} after ${cause.code ?? error.name} (${attempt}/3)`);
      await delay(attempt * 500);
    }
  }
}

export async function checkArchiveRange(url) {
  await request(url, { headers: { Range: "bytes=0-127" } }, async (response) => {
    if (response.status !== 206) await response.body?.cancel();
    assert.equal(response.status, 206, "expected 206 Partial Content");
    const range = response.headers.get("content-range");
    const rangeMatch = /^bytes 0-127\/(\d+)$/.exec(range ?? "");
    assert.ok(rangeMatch && Number(rangeMatch[1]) >= 128, `invalid Content-Range: ${range}`);
    const body = Buffer.from(await response.arrayBuffer());
    assert.equal(body.length, 128, "expected 128 archive bytes");
    assert.equal(body.toString("ascii", 0, 7), "PMTiles", "invalid archive signature");
    assert.equal(body[7], 3, "expected PMTiles version 3");
  });
}

async function fetchText(path) {
  return request(BASE + path, {}, async (response) => {
    if (!response.ok) {
      await response.body?.cancel();
      throw new Error(`${path} -> ${response.status}`);
    }
    return response.text();
  });
}

async function check(name, fn) {
  try {
    await fn();
    console.log(`  PASS  ${name}`);
  } catch (e) {
    console.error(`  FAIL  ${name}  ${e.message}`);
    process.exitCode = 1;
  }
}

async function main() {
  console.log(`Smoke-testing ${BASE}`);

  const html = await fetchText("/atlas");
  const appJs = await fetchText(
    html.match(/src="\/app\.js\?v=[^"]+"/)[0].replace(/src="|"/g, ""),
  );

  await check("index.html references app.js with cache-buster", async () => {
    assert.match(html, /\/app\.js\?v=jakarta-atlas-/, "no app.js cache-buster");
  });

  // The client has to be LOAD-BLOCKING. It used to be appended by loader.js
  // after a dynamic import, and a script appended that way does not delay the
  // load event — so the browser reported the page loaded while the atlas was
  // still an inert shell, and every check that reads the page on load was
  // reading that shell instead of the map.
  await check("index.html loads the atlas client as a load-blocking script", async () => {
    assert.match(
      html,
      /<script src="\/app\.js\?v=[^"]+" defer><\/script>/,
      "app.js is not a deferred, load-blocking script",
    );
    assert.match(
      html,
      /<script type="module" src="\/loader\.js\?v=[^"]+"><\/script>/,
      "loader.js is not a module script, so MapLibre does not delay load",
    );
  });

  await check("index.html references style.css with cache-buster", async () => {
    assert.match(html, /\/style\.css\?v=jakarta-atlas-/, "no style.css cache-buster");
  });

  // A preload fetches the whole archive (10+ MB) with no Range header.
  await check("index.html does not preload PMTiles", async () => {
    assert.doesNotMatch(html, /<link rel="preload"[^>]+\.pmtiles/);
  });

  await check("app.js declares ATLAS_BUILD_TAG", async () => {
    assert.match(
      appJs,
      /const ATLAS_BUILD_TAG = "jakarta-atlas-\d{8}-\d+-[0-9a-zA-Z_-]+";/,
      "ATLAS_BUILD_TAG should look like jakarta-atlas-YYYYMMDD-<epoch>-<sha|local>",
    );
  });

  await check("deployed build matches HTML and release stamp", async () => {
    const tag = appJs.match(/const ATLAS_BUILD_TAG = "([^"]+)"/)[1];
    assert.ok(html.includes('/app.js?v=' + tag));
    assert.ok(html.includes('/style.css?v=' + tag));
    assert.ok(html.includes('/theme.js?v=' + tag));
    assert.ok(html.includes('/i18n.js?v=' + tag));
    assert.ok(html.includes('/translations.js?v=' + tag));
    assert.ok((await fetchText('/i18n.js?v=' + tag)).includes('jakarta-atlas-language'));
    assert.ok((await fetchText('/translations.js?v=' + tag)).includes('Air permukaan'));
    assert.ok((await fetchText('/theme.js?v=' + tag)).includes('jakarta-atlas-theme'));
    if (process.env.EXPECTED_BUILD) assert.equal(tag, process.env.EXPECTED_BUILD);
  });

  await check("app.js adds layers on style.load, not after every tile", async () => {
    assert.match(appJs, /mapInstance\.isStyleLoaded\(\)/, "no isStyleLoaded() check");
    assert.match(appJs, /mapInstance\.once\("style\.load"/, "no style.load fallback");
  });

  await check("app.js adds the buildings layer (jkt-buildings)", async () => {
    assert.match(appJs, /id:\s*"jkt-buildings"/);
  });

  await check("app.js adds the waterways layer", async () => {
    assert.match(appJs, /id:\s*"waterways-line"/);
  });

  await check("app.js calls applyAllLayers() from onMapReady", async () => {
    assert.match(appJs, /applyAllLayers\(\);/);
  });

  await check("app.js posts a ready handshake with version + sources", async () => {
    assert.match(appJs, /postMsg\("ready",\s*\{/, "no ready postMessage");
    assert.match(appJs, /ATLAS_BUILD_TAG/, "build tag not referenced in ready payload");
    assert.match(appJs, /buildingsPresent/, "no buildingsPresent flag");
  });

  await check("app.js has a fail-loud self-test for missing buildings", async () => {
    assert.match(appJs, /jkt-buildings.*missing after onMapReady|buildings layer is missing/i);
  });

  await check("/jakarta-buildings.pmtiles responds with Range support", async () => {
    await checkArchiveRange(BASE + "/jakarta-buildings.pmtiles");
  });

  await check("/jakarta-waterways.pmtiles responds with Range support", async () => {
    await checkArchiveRange(BASE + "/jakarta-waterways.pmtiles");
  });

  await check("/jakarta-buildings.pmtiles has CORS for the dashboard origin", async () => {
    await request(BASE + "/jakarta-buildings.pmtiles", {
      method: "OPTIONS",
      headers: {
        Origin: "https://jakarta.nonarkara.org",
        "Access-Control-Request-Method": "GET",
      },
    }, async (response) => {
      await response.body?.cancel();
      assert.equal(response.headers.get("access-control-allow-origin"), "*");
    });
  });

  const ok = process.exitCode !== 1;
  console.log(ok ? "\nALL PASS" : "\nFAILURES -- see above");
  process.exit(ok ? 0 : 1);
}

if (import.meta.main) main().catch((e) => {
  console.error("smoke test crashed:", e);
  process.exit(2);
});
