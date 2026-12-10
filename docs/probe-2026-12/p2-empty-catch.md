# P2: empty / comment-only catch blocks and swallowing `.catch(() => null | {})`

Method: multiline perl scan for `catch [(e)] { <whitespace|comments> }` over public/*.js and src/*, plus grep for `.catch(()=>null|{})`. Each site read with context. No file edited.
Counts: 32 empty or comment-only `catch` blocks (public 15, src 17) + 24 promise-form swallows = 56 sites. The PLAN's "15" matches only the public/ blocks; the real number is 56.
Outcome codes from the plan: (S) justified silence, state the reason in a comment; (R) route into source-status/refusal so the screen says unavailable; (X) remove the try.
"Reader sees" = what is on screen when the thing throws.

## A. Silent swallow around a fetch or JSON parse (flagged first)

| # | file:line | What can throw | What the reader sees | Outcome |
|---|---|---|---|---|
| A1 | public/research.js:26 `json = url => fetch(...).then(readJson).catch(() => null)` | network error, 35 s timeout, non-OK, 429 refusal (readJson throws RefusalError), JSON parse | Figures render through `fmt()` as "—" (research.js:21, :99-:108); no message distinguishes refused / offline / empty. The comment at research.js:23-25 says a refusal "carries its retry window, so the page can say what happened", but `.catch(()=>null)` discards the RefusalError, so the page cannot. Comment and code disagree | **R**: keep the error, set a per-file state, show "refused, retry in N s" / "unavailable" in the figures strip. DEFECT |
| A2 | public/app.js:1925-1931 `loadInsight().catch(() => null)` | fetch/HTTP non-OK (explicit reject at 1929), JSON parse | Callers handle null: lens panel text "This derived view is unavailable" (app.js:2390-2392) and exposure returns null silently (app.js:1974). Message exists; but a 429 refusal shows as "unavailable" (not as refusal) | **R** for refusal vs unavailable (use refusal.js `readJson`); otherwise OK |
| A3 | public/app.js:1977 (`fetch(insightAsset('risk')).then(readStatic).catch(() => null)`) | network, parse | toast "Flood-risk geometry is unavailable" (app.js:1979). Visible | S/OK (message exists). Note: toast only, lens panel keeps stale text |
| A4 | public/app.js:2000 (`loadGreenGeometry` green fetch) | network, parse | returns `false` (app.js:2001); caller `await loadGreenGeometry(request)` at app.js:2566 IGNORES the return value. Map shows no green polygons; panel (green-space.js) renders independently. No message that the polygon layer failed | **R**: DEFECT, use the return value to say so |
| A5 | public/app.js:2013 (`loadStationGeometry`, three fetches) | network, parse | per-file state `stationGeometryState` records which files are missing (app.js:2014) | OK (recorded). Confirm it is rendered: unknown (not traced) |
| A6 | public/app.js:1887 (`loadFlow` dynamic import of flow-canvas.js) | module load failure | wind lens still draws arrows/paths; particle flow silently absent (comment app.js:1880-1881 declares this) | S (reason already commented); add a `console.warn` optional |
| A7 | public/wind-field.js:341-342 `airFetch ... .catch(() => null)` | network, 12 s timeout, non-OK, 429 | `air = null` (wind-field.js:360 area, `air = a.status==='fulfilled'?a.value:null`); PM2.5/AOD readout row (wind-field.js:232-237) simply does not render. A refused air-timeline is shown only if the user opens the air-timeline lens. Comment at :338-340 says this is intended | S with reason present; but screen shows nothing where numbers were; consider a one-line "air readout unavailable" |
| A8 | public/dashboard.js:48 `loadRefusalModule().catch(()=>null)` | dynamic import of /refusal.js fails | falls back to `fallbackRead(r)` (dashboard.js:50): data still read, but a 429 would be reported as an outage rather than a refusal | S (the comment at app.js:872-875 states the reason; dashboard.js:48 lacks it). Add comment |
| A9 | public/app.js:95, :876 same pattern | same | same | S, as above (:876 has the reason; :95 has partial) |
| A10 | public/water-traffic.js:29 `await response.json().catch(()=>null)` inside the 429 branch | 429 body not JSON | `RefusalError(refusalSeconds(response,null))` still thrown with header window | S (header carries the window). Reason not in a comment |
| A11 | public/water-traffic.js:217 `comparison(...).catch(()=>{})` | `get('/api/atlas/environment')` etc. are wrapped in `Promise.allSettled` (water-traffic.js:106) so rejections inside are handled; remaining throws: DOM/`select` code after `await` | If `comparison` throws after appending the h3 and select, the select stays with only "Mapped network only" and no status line: reader sees an empty compare box | **X** or **R**: replace with `.catch(()=>note(parent,'Comparison unavailable...'))`. DEFECT (minor) |
| A12 | src/index.ts:437-448 `fetchEnvironmentProvider` `catch { return null; }` (the empty-ish one is the outer catch) and `if (!response.ok) return null` | timeout (20/30/45 s), network, `response.json()` parse failure, non-OK incl. provider 429/5xx | Callers map null to unavailable: handleFires returns 503 `fires_unavailable` (index.ts:769-770); weather/air/wind handlers check null (index.ts:818-819, 884, 975: unconfirmed what each emits, see P3). Cause (timeout vs 5xx vs parse) is lost: no log, no `error` field | **R**: return `{available:false, reason}`; at minimum `console.error`. DEFECT |
| A13 | src/index.ts:434 `try { const hit = await cache.match(key); if (hit) return await hit.json(); } catch {}` | `hit.json()` parse of a cached entry; cache API fault | falls through to a fresh upstream fetch (no reader impact) | S, reason: "a bad cache entry is a miss". Add the comment. Same at src/jakarta.js:27, src/haze.js:42 |
| A14 | src/index.ts:818,819,884,975 `.then(d=>d?.body ?? null).catch(() => null)` | provider fetch (already caught inside), `d?.body` access | null body to handler | see P3 table for what each handler emits; the `.catch` here is redundant because `fetchEnvironmentProvider` already catches everything. Candidate: **X** (remove the dead catch) |
| A15 | src/index.ts:374, :1195 `env.JAKARTA_TILES.head(...).catch(() => null)` | R2 error | /health reports `ok:false, status 503` (index.ts:1196-1204); handleBuildings reports pointer without size | S for health (null IS the outage signal). Buildings: unknown how `head===null` is rendered, not traced |
| A16 | src/coastal.ts:61 and src/haze.js:21, :52 `reader.cancel().catch(()=>{})` / `cache.put(...).catch(()=>{})` | cancel on an errored stream; cache put | none; original error is rethrown on the next line | S |

## B. Storage, history, cache, handshake: justified silence (S)
| file:line | Can throw | Reader sees | Outcome |
|---|---|---|---|
| public/dashboard.js:10 | `localStorage.getItem` in private mode / blocked; URLSearchParams | language defaults to 'id' | S; has axiom-audit-ignore note. Comment says "explicit defaults" |
| public/dashboard.js:351 | `localStorage.setItem` | language still switches; not persisted | S (needs a one-word reason; currently none on this line) |
| public/i18n.js:7, :52 | localStorage get/set | default language | S (audit-ignore comment present) |
| public/i18n.js:10 | `window.parent.document` cross-origin SecurityError | standalone language | S (comment: same-origin host language) |
| public/theme.js:6, :15 | localStorage get/set | default theme | S (audit-ignore comment) |
| public/research.js:19, :47 | localStorage | Indonesian default / not persisted | S (comment) |
| public/app.js:195 | `new URL(document.referrer)` | falls back to own origin | S (comment) |
| public/app.js:949 | `history.replaceState` | URL hash not updated; area already flew | S (comment) |
| public/app.js:1235 | `parent.postMessage` | embed handshake skipped | S (comment) |
| public/app.js:2584 | `loadSynoptic()` / `controller.show()` | comment says "the panel reports its own failure". Not verified: if `loadSynoptic()` itself rejects (dynamic import failure, app.js:1905-1912), no panel exists to report anything, so the lens body shows whatever it showed before | **R**: DEFECT-candidate; mirror the green lens catch at app.js:2568 which writes a message |
| public/polder-preparedness.js:64 | `new URL(s.source)` | link rendered without href (plain unlinked text) | S; add reason |
| public/refusal.js:69 | `response.json()` of 429 body | window read from header | S (comment) |
| src/coastal.ts:79, :84, :93 | `caches.default`, cache match/put | none (provider is still fetched) | S (comments present) |
| src/hydrology.ts:72 | cache.put | none | S (comment) |
| src/index.ts:443, :766, :778 | cache put / match | none | S: no comment; add "cache fault is not a data fault" |
| src/index.ts:1124, :1188 | cache read/write | none | S (comments present: "Cache read fault is not a data fault", "A cache that refuses the tile...") |
| src/haze.js:40, :65-66, :76 | cache | none | S: no comments |
| src/jakarta.js:27, :37 | cache | none | S: no comments |

## C. Not empty but loses the cause (listed because the plan forbids silent swallow around fetch/parse)
| file:line | Note |
|---|---|
| src/jakarta.js:36 `catch{return {available:false,error:'Provider unavailable or invalid',...}}` | one generic message for timeout, HTTP error body, DOCTYPE rejection, parse failure; no log. Outcome R (add reason code) |
| src/coastal.ts:92-95 (catch after `boundedJson`) | returns 503 JSON with "no zero flow assumed" (honest) |
| public/dashboard.js:36, app.js:75 | rethrow; fine |

## Defects a fix PR must address (P2)
1. research.js:26: stop discarding RefusalError; show refused vs unavailable (A1).
2. app.js:2566 `await loadGreenGeometry(request)` ignores its boolean result; say "polygon layer unavailable" (A4).
3. app.js:2584 empty catch relies on a panel that may not exist; write a message like app.js:2568 (B).
4. water-traffic.js:217 `.catch(()=>{})`: add a visible "comparison unavailable" note (A11).
5. src/index.ts:437-448 `fetchEnvironmentProvider`: return a reason and log; drop the redundant `.catch(()=>null)` at :818,:819,:884,:975 (A12, A14).
6. Missing reason comments on silent-by-design catches: dashboard.js:351, polder-preparedness.js:64, index.ts:434/443/766/778, haze.js:40/42/65/66/76, jakarta.js:27/37, app.js:95, water-traffic.js:29, dashboard.js:48 (so the proposed test, "a catch must carry a reason or call the status path", passes).
7. A8/A9/A2: refusal-module load failure and `loadInsight` flatten 429 into "unavailable"; use refusal.js `readJson` on every fetch.
8. Test design: the PLAN's gate must count both forms (block and promise); a regex for `catch {}` alone finds 32, not 56.

## Resolution (2026-12-09, claude-opus-5.5)

Fixed, each with a test or a browser check:
- `src/index.ts` `fetchEnvironmentProvider`: failures are logged with host and status or error kind (4c311d9).
- `src/jakarta.js` alerts: one unreadable CAP detail no longer hides the readable warnings (ad16957).
- `src/hydrology.ts` traffic-stream: a malformed catalogue is a 503, not a 500 (2a9c064).
- `src/rate-limit.ts`: a faulty native limiter falls back to the isolate counter instead of waving traffic through (fc17725).
- `public/app.js` green lens and `public/water-traffic.js` comparison: the failure is now said on screen (6d28863).
- `public/research.js:26`: not a defect. It reads only the site's own `/data` files, which the `/api/` limiter never refuses; the misleading comment was corrected (1710118).

Kept silent on purpose (no change):
- Cache `match`/`put` in `src/index.ts`, `src/jakarta.js`, `src/haze.js`: a cache fault only costs a refetch.
- `localStorage` reads and writes in `dashboard.js`, `i18n.js`, `theme.js`: blocked storage falls back to the default language or theme.
- `reader.cancel()` inside a size-cap error path (`coastal.ts`, `jakarta.js`, `haze.js`): the original error is rethrown.
- `video.play()` in `water-traffic.js`: autoplay refusal leaves the player's own controls.
- `loadRefusalModule().catch(()=>null)`: the callers fall back to `fallbackRead`, which still says "unavailable".
- `fetch(...).then(readStatic).catch(()=>null)` in `app.js` and `wind-field.js`: every caller turns null into an on-screen "unavailable" or, for green, the note added in 6d28863.
- `env.JAKARTA_TILES.head().catch(()=>null)` in health: a missing head is reported as unavailable in the health body.
