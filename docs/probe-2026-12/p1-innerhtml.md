# P1: every innerHTML / outerHTML / insertAdjacentHTML write in public/*.js

Method: `grep -nE "innerHTML|outerHTML|insertAdjacentHTML" public/*.js`, then each statement read in full. No file edited.
Count: 64 assignment lines (dashboard.js 24, official-data.js 20, app.js 10 assignment lines + 5 clears/reads on other lines, flood-data.js 9, wind-field.js 1). Zero `outerHTML`, zero `insertAdjacentHTML`, zero `document.write` in public/*.js. (The PLAN says ~68; the grep also hits `i18n.js:13` and `reference-language.js:40`, which are regex helpers, not writes.) Several lines hold two writes (e.g. dashboard.js:86, official-data.js:67, :86).

## Escape helpers (found first)
| Helper | Where | What it does | Gap |
|---|---|---|---|
| `esc(v)` | public/dashboard.js:12 (shared by flood-data.js and official-data.js, same classic-script global scope) | HTML-escapes & < > " ' ; null becomes '' | Escapes text and quoted-attribute context only. Does NOT make a URL safe: `href="'+esc(url)+'"` still accepts `javascript:`/`data:` |
| `escapeHtml(v)` | public/app.js:175 | identical mapping | same URL gap |
| `num(n,d)` | public/dashboard.js:13 | returns a locale string only if `typeof n==='number' && isFinite`, else '—' | safe: output cannot carry markup |
| `date(v)` | dashboard.js:14 | validated via Date.parse, else a constant | safe output (still `esc`'d by most callers) |
| `unavailable()`, `evidence()`, `sourceRow()`, `warningText()`, `publicLink()` (official-data.js:8), `floodLink()` (flood-data.js:6), `accessState()` (flood-data.js:19) | various | each esc()s its arguments internally | URL args are escaped, not scheme-checked |
| `fmtNum`, `formatLocal` (app.js:1360) | app.js | number formatter / validated date or constant | safe output |
| `catalogSource(url)` | official-data.js:129 | `^https://[^\s<>"']+$` check | the ONLY scheme guard on a rendered href in the innerHTML paths |
| `safeUrl(u)` | water-traffic.js:55 | http(s) allow-list | used with DOM APIs (`a.href=`), not innerHTML |
| DOM-API pattern `el(tag,text)` | water-traffic.js:56 (textContent) | no markup | water-traffic.js has no innerHTML at all |

Sources abbreviated: UP = upstream API payload via the Worker (/api/...); STATIC = repo data file /data/jakarta-v1/*.json|geojson (built from publisher data, so still publisher-origin text); CONST = literal; OWN = number or boolean computed in this file; CAT = translation catalog / `t()` literal; URL = location/query; LS = localStorage.

---
## A. UNESCAPED-UPSTREAM rows (put first)

| # | file:line | Interpolated value | Source | Context | Why it matters |
|---|---|---|---|---|---|
| A1 | public/app.js:1425 | `date` (each element of `product.dates`), twice: `value="'+date+'"` and text `date+' UTC'` | UP: /api/atlas/environment `products[].dates[]` (client checks only `Array.isArray(data.products)`, app.js:1459). Worker side: dates come from `Date.toISOString()` or digit-only regex captures (src/index.ts:~463-481), so live payload cannot carry markup today; this is defence in depth | double-quoted attribute value AND text node | Unescaped string breaks out of the attribute and the option. Clearest client-side hole (Worker currently prevents exploitation). Fix: `escapeHtml(date)` in both places, or build options with DOM `new Option()` |
| A2 | public/dashboard.js:137 | `s.lng`, `s.lat` in `data-lng="'+s.lng+'" data-lat="'+s.lat+'"` | STATIC route detail JSON (`r.detail`, fetched by `get()` dashboard.js:142) | attribute value | no type check; a string with `"` escapes the attribute. Fix: `num`-style guard (`Number.isFinite`) or esc |
| A3 | public/dashboard.js:157 | `lng`, `lat` from `f.geometry.coordinates` in `data-lng/data-lat` | STATIC /data/jakarta-v1/<kind>.geojson | attribute value | same as A2 |
| A4 | public/dashboard.js:86-89 (via :89) | `(r.temperatureC??0)*2` in `style="--height:...px"` | UP weather forecast | attribute (style) | arithmetic coerces, so a string cannot inject, but a non-numeric string renders `--height:NaNpx` (silent bad render, not XSS). Listed because it is an upstream number with no `Number.isFinite` guard (the sibling `num()` call two tokens earlier is guarded) |
| A5 | public/dashboard.js:279 (row template ~:279-295) | `r.id` in `data-source="'+r.id+'"` | OWN: descriptor ids are literals in SOURCE_DESCRIPTORS (dashboard.js:236-251) | attribute | not upstream today; flagged only because it is raw. Allow-list in the test with the reason "literal id" |

URL-scheme gaps (esc() cannot stop `javascript:`). All are `href="'+esc(x)+'"` or `publicLink(x)`:
| # | file:line | URL value | Source | Verdict |
|---|---|---|---|---|
| U1 | public/dashboard.js:114 | `a.sourceUrl` (BMKG CAP link) | UP /api/jakarta/alerts | not checked client side, BUT the Worker only emits a URL it validated as `https://www.bmkg.go.id/alerts/nowcast/<lang>/<id>.xml` (src/jakarta.js:80-81, passed through normalizeCap at :82). Safe today by Worker contract; client trusts it |
| U2 | public/app.js:1397 | `product.sourceUrl` | UP /api/atlas/environment | href, esc only; Worker sets it from constants or `product.documentation` (src/index.ts ENV_PRODUCTS), so literal today |
| U3 | public/app.js:1412 | `product.legendUrl` | UP /api/atlas/environment | href, esc only; Worker builds it from constants (index.ts:~471,~490) |
| U4 | public/official-data.js:42 (via publicLink :8) | `p.sourceUrl` | STATIC projects.json | href, esc only |
| U5 | public/official-data.js:46 | `d.sourceUrl` | STATIC flood-reference.json | same |
| U6 | public/official-data.js:51 | `a.sourceUrl` | STATIC (city-context floodAccess) | same |
| U7 | public/official-data.js:55 | `f.sourceUrl` | STATIC city-context facts | same |
| U8 | public/official-data.js:57 | `v.sourceUrl`, `v.documentUrl` | STATIC city-context | same |
| U9 | public/official-data.js:58 | `p.url` | STATIC city-context documents | same |
| U10 | public/flood-data.js:19 (accessState), :111 | `state.sourceUrl`, `d.sourceUrl` via floodLink | STATIC flood-network.json / bpbd-water-reference.json | same |
| U11 | public/official-data.js:154 | `source` | STATIC source-catalog.json | GUARDED by catalogSource (https only). The model to copy |
| U12 | public/dashboard.js:198 | `r[1]` raw in `href="'+r[1]+'"` | CONST ledger (dashboard.js:179+) | constant, safe, but raw; allow-list with reason |

Severity note: STATIC rows are built by repo scripts from publisher data. They are as safe as that build step; none of the build scripts were audited here (unknown). A shared `safeHref(url)` (https only, else render text without link) fixes U1-U10 in one helper.

---
## B. Escaped or non-string rows (all other sites)

| file:line | Interpolated values | Source | Escaped? |
|---|---|---|---|
| dashboard.js:65 | `lang` (ternary to 'en'/'id'), button text constants | OWN/CONST | n/a, no data |
| dashboard.js:78 | `p.name`, `p.kota`, `row.conditionId/En`, `row.issuedAt`, `row.temperatureC`, `row.validAt` | UP weather | esc / `admin()` inside esc / num / date inside esc; evidence() esc. Yes |
| dashboard.js:80 | `p.code`, `p.name`, `p.kota` | UP | esc. Yes |
| dashboard.js:86 | `unavailable(...)` constant, '' | CONST | n/a |
| dashboard.js:89 | `t()` strings, `r.temperatureC` (num + A4), `r.validAt` time | UP | text esc/num; style = A4 |
| dashboard.js:90 | validAt, condition, temperatureC, humidityPct, windKph, windDirection, cloudPct | UP | esc/date/num. Yes |
| dashboard.js:94 | label_id/label, aqi, pm25, observedAt | UP air | esc/num/evidence. Yes |
| dashboard.js:98 | unavailable() | CONST | n/a |
| dashboard.js:100 | `s.code`, `s.name`, meanDailyMax, period, worstDay ispu/date/kategori/criticalPollutant, `d.retrievedAt`, `d.observedAt.latestPeriod` | UP ISPU | all esc/num/evidence. Yes. (`kat(k)` falls back to the raw `k` which then goes through esc.) |
| dashboard.js:112 | unavailable() | CONST | n/a |
| dashboard.js:114 | `a.headline`, description, instruction, severity/urgency/certainty, `a.expires`, `a.id`, `a.sourceUrl`, `d.publishedAt` | UP alerts | text/attrs esc. Yes. href = U1 |
| dashboard.js:118 | `d.reportCount` (num; guarded by hasFloodReports), `d.fetchedAt` | UP flood | num/evidence. Yes |
| dashboard.js:124 | `q.magnitude`, `q.depthKm`, `q.region`, `q.felt`, `q.observedAt` | UP quake | num / sourceRow esc / evidence. Yes |
| dashboard.js:127, 136, 141 (`'<p>'+t()+'</p>'`), 143 | constants / unavailable() | CONST | n/a |
| dashboard.js:132 | `r.id`, `r.short`, `r.name`, `r.stopCount`, `(r.id===chosenRoute)` | STATIC transit | esc/num/boolean. Yes |
| dashboard.js:137 | `routeDetail.short/name`, `d.headsign`, `f.start/end/seconds`, `s.name` esc; `s.lng/s.lat` raw | STATIC | text yes; A2 for lng/lat |
| dashboard.js:153 | constants, unavailable() | CONST | n/a |
| dashboard.js:157 | `p.name`, `p.kelurahan`, `p.kecamatan`, `kindLabel`, `d.features.indexOf(f)` (OWN int) | STATIC geojson | esc; lng/lat = A3 |
| dashboard.js:198 | `r[0]`, `r[2..7]` esc; `r[1]` raw | CONST | esc; r[1] = U12 |
| dashboard.js:279 | `r.name/tier/label/scope/rule/verdict/state/retry`, `r.stamp`, `ago()` | CONST + OWN + feedRefusals retry seconds | esc around everything except `r.id` (A5) and the `verdict/rule/scope` which are esc'd when built (dashboard.js:272-274). Yes |
| dashboard.js:372 | `a.id`, `a.indonesian`, `a.name`, `a.category` | STATIC explore areas | esc. Yes |
| app.js:18 | constant markup | CONST | n/a |
| app.js:834 | `p.label_id/label`, `p.aqi`, `p.pm25`, `p.category`, `p.provenance.source/tier`, `p.observedAt`, `refused` | UP air | all via escapeHtml / evidenceCell (app.js:770). Yes. (NaN risk: `Math.round(p.aqi)` on a non-number prints "NaN AQI" inside escapeHtml; render defect, not injection) |
| app.js:858 | `p.name`, `p.height`, `p.source` | STATIC landmarks | escapeHtml. Yes |
| app.js:903 | clears to '' | CONST | n/a |
| app.js:911 | `area.category`, `area.name`, `area.indonesian`, `lang` literal | STATIC areas | escapeHtml. Yes |
| app.js:1119 | `bldg`, `h.toFixed(1)` (supportedBuildingHeight returns number), `HEIGHT_SOURCE_LABEL[hs]||hs`, `props.name`, `FOOTPRINT_SOURCE_LABEL[props.src]||props.src` | tile properties from PMTiles (built from OSM) | escapeHtml. Yes |
| app.js:1144 | `props.name`, `props.height`, `props.source`, `props.osm` | landmark tile props | escapeHtml. Yes |
| app.js:1386 | `names[product.id]||product.layer||product.id`, `product.source`, `product.tier`, `product.date` | UP environment | escapeHtml. Yes |
| app.js:1394 | clears | CONST | n/a |
| app.js:1397 | `p[0]`, `p[1]` pairs (product.source/tier/date/resolution/units/timePrecision/windowDays, formatLocal) | UP | escapeHtml; href = U2 (Worker emits constants) |
| app.js:1412 | `notes[product.id]` (CONST lookup; undefined prints "undefined" for an unknown id, escapeHtml(undefined) returns '' so safe), legend colours CONST, `product.legendUrl` | UP | text yes; href = U3 |
| app.js:1425 | see A1 | | |
| app.js:1462 | `i`, `f.observedAt` | UP radar frames | index OWN, date escapeHtml. Yes |
| app.js:1494 | `p.id`, `p.name_id/name`, `p.precipitationMm`, `p.intervalSeconds`, `p.next24hMm`, `p.forecastFromUtc/ToUtc`, `p.validAt`, `rainfallRefusalText` | UP rainfall | all escapeHtml. Yes. (`p.intervalSeconds/60` of a string = NaN, inside escapeHtml) |
| flood-data.js:39 | `cards.join('')` (cards built :27-38) | UP + OWN | `active[0].headline` esc, names esc, nums num, evidence(). Yes |
| flood-data.js:43, 74, 88, 109 | unavailable() | CONST | n/a |
| flood-data.js:50 | `river`, `rows.length`, `s.name`, `s.city`, `s.siaga[].original`, `siagaLabel(b)` (b.level only used in a lookup, but fallback `'SIAGA '+s.level` is RAW), `upstream names` | STATIC flood-network.json | river/names/original esc'd. **`siagaLabel` fallback `'SIAGA '+s.level` is unescaped (flood-data.js:7, used in :50)**: STATIC, but a string level injects. Listed in defects |
| flood-data.js:82 | counts via num, `r.kelurahanCode`, `r.kelurahan`, `r.kota`, `r.beratPolygons`, `r.polygons`, `r.wni` | STATIC | esc/num. Yes. `sumKey` adds `r[k]||0` (string concatenation risk, then num() returns '—' so safe) |
| flood-data.js:93 | `condLabel(k)`, `s.name`, area, kota etc. | STATIC | esc. Yes |
| flood-data.js:111 | `s.name`, `latestCm`, `changeCmPerHour`, `d.observedAt`, `d.source`, `d.checkedAt`, `d.sourceUrl` | STATIC | esc/num/evidence. Yes; href = U10 |
| official-data.js:34, 86 | unavailable() | CONST | n/a |
| official-data.js:36 | `p.sector`, `sectorLabel(s)` | STATIC | esc. Yes |
| official-data.js:42 | `p.id`, `p.name`, `p.sector`, `p.proposedCost`, `p.expectedStart`, `p.landArea`, `p.location`, `p.sourceUrl`, `p.coordinates` (presence) | STATIC projects.json | esc everywhere; href = U4 |
| official-data.js:45 | '' | CONST | n/a |
| official-data.js:46 | `d.sourceUrl`, `d.publisher`, `d.periods`, `d.fileUpdatedAt`, `d.retrievedAt` | STATIC | esc; href U5 |
| official-data.js:49 | `r.kelurahan`, `r.kecamatan`, `r.kota`, `r.year`, `r.records` | STATIC | esc/num. Yes |
| official-data.js:51 | `a.reasonId/En`, `a.checkedAt`, `a.sourceUrl` | STATIC | esc; href U6 |
| official-data.js:55 | `f.qualifier`, `f.value`, `f.unitId/En`, `f.labelId/En`, `f.period`, `f.page` (**raw**: `t('halaman','page')+' '+f.page` goes into publicLink's label, which IS esc'd) | STATIC | esc; href U7 |
| official-data.js:57 | `v.instrument`, `v.summaryId/En`, `v.sourceUrl`, `v.documentUrl` | STATIC | esc; href U8 |
| official-data.js:58 | `p.year`, `p.title`, `p.tier`, `p.url` | STATIC | esc; href U9 |
| official-data.js:67 | constant | CONST | n/a |
| official-data.js:90 | `r.kelurahan`, `r.population.residentsOnSevere` etc via paperBars | STATIC insight.json | paperBars esc's r[0],r[1],r[3]; r[2] is arithmetic only (official-data.js:79). Yes |
| official-data.js:95, 97, 99 | same pattern | STATIC | Yes. `(100*r[2]/max).toFixed(1)` gives "NaN" if r[2] is a non-number, never markup |
| official-data.js:110 | `row()` helper (official-data.js:~104) inserts `value` and `stamp` raw; every caller passes num/`counted()`/`missing`/`esc()`ed `checked()` output | STATIC | Safe only by caller discipline: the helper itself escapes nothing. Add to the test allowlist with reason, or escape inside `row()` |
| official-data.js:145 | (textContent in `status`; line also clears `results.innerHTML=''`) | CONST | n/a |
| official-data.js:151 | `record.*` through `text()`, `original()`, `esc()`, `publicLink(source,name)`; `PAPER_CATALOG_STATES[record.status]` (record.status validated by `Object.hasOwn` at :137) | STATIC source-catalog.json | Yes; href guarded (U11) |
| wind-field.js:151 | constant SVG string | CONST | n/a |

Rows explicitly NOT writes (grep noise): i18n.js:13, reference-language.js:40 (regex-escape helpers), app.js:1411 comment-level text; water-traffic.js uses DOM construction + textContent only.

## Defects a fix PR must address (P1)
1. app.js:1425: escape `date` (client-side defence in depth; Worker output is digit-only today) in `<option value="...">` and its text (A1). Highest priority; reachable from /api/atlas/environment.
2. dashboard.js:137 and :157: guard or escape `data-lng`/`data-lat` (A2, A3). Use `Number.isFinite` and emit via `num`-like raw-number formatter, else drop the row.
3. One shared `safeHref(url)` (https/http only, else no link) applied to U1-U10; the model is `catalogSource` official-data.js:129. esc() alone does not neutralise `javascript:`.
4. flood-data.js:7 `siagaLabel` fallback `'SIAGA '+s.level` returns a raw value into markup at :50: wrap in `esc` or restrict to integers.
5. dashboard.js:89 `--height:` computed from an unguarded upstream number: add `Number.isFinite` (render `0` or omit the bar, never `NaNpx`).
6. dashboard.js:279 `data-source="'+r.id+'"` and dashboard.js:198 `href="'+r[1]+'"`, official-data.js:110 `row()`: raw but constant/caller-escaped; add to the allowlist in `scripts/test-html-escape.mjs` WITH those reasons, or escape (cheap).
7. Test scope note: the PLAN's test parses template literals, but this codebase builds markup by string concatenation with `'...'+x+'...'`, not template literals. A regex for `${...}` will find almost nothing here. The test must parse concatenation operands (an AST pass, e.g. acorn if already in devDependencies: unknown, or a tokenizer) or the PLAN's expected count and gate are meaningless.
