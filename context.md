## Current state (13 December 2026)

> **Note:** Chronological session entries below append at the **bottom** of this file (some early October notes sit above later ones). Read this summary and the bottom entries first.

- **Live URL:** `https://jakarta.nonarkara.org` (canonical Worker `https://jakarta-3d-atlas.drnon.workers.dev`)
- **Cloudflare Worker:** `jakarta-3d-atlas`
- **Build ID source:** `ATLAS_BUILD_TAG` in `public/app.js` (also stamped into `public/index.html`, `public/dashboard.html`, `public/dashboard.js`, `public/research.html`)
- **Build `jakarta-atlas-20261212-1797054883-611414f`** is live at stamp `3519d16`. Both hostnames passed three matching-byte probes. The release passed all 12 gate steps, including 67 test suites, and all 170 rendered checks. The API smoke passed 35 of 38 checks. BMKG returned HTTP 503, so three coastal-data checks could not run. [Deployed MSH evidence](docs/msh/MSH-EVIDENCE.md) · [Production CI](https://github.com/Nonarkara/jakarta-dashboard/actions/runs/48939459815)
- **December 13 live monitor.** the rendered job passed. The geometry job left two cases unverified. The polder budget did not compute at 768 × 900 in Indonesian, and the haze wind flow did not start at 1440 × 900 in English. The run retained its screenshots. [Scheduled run](https://github.com/Nonarkara/jakarta-dashboard/actions/runs/49084531998)
- **Production gate:** `bash scripts/gate-local.sh` (also mirrored by `.github/workflows/gate.yml`)
- **Canonical release:** `RELEASE_AGENT=<name> npm run release`, then `git push origin main`. To verify an existing stamp and recover evidence, use `npm run release -- --verify-live <build-tag>`.
- **Three anti-slop lock layers:**
  1. Commit hook: `.githooks/pre-commit` (`bash scripts/install-hooks.sh` once per clone)
  2. Gate ratchet: `scripts/slop-ratchet.mjs` (rejects open S1 findings after the allowlist is applied)
  3. Release review receipt: `scripts/check-review-receipt.mjs` checks `design/review-receipt.json` (`uiFingerprint` of `public/*.{css,html,js,mjs}` + independent auditor != builder)
- **December 12 changes.** Observation and Quick jump reflow at enlarged text. The pressure layer can retry while independent rainfall stays readable. The design record now reflects the 60% visible-map floor. [Independent review](design/review-receipt.json) · [Provider and browser coverage](docs/probe-2026-12/provider-states.md)
- **Open owner items:**
  - Walkthrough with Indonesian friend in Jakarta + three pilot gaps
  - Agency data-use terms & better elevation source (BIG DEMNAS / LiDAR)
  - [Provider-state checks](docs/probe-2026-12/provider-states.md) records tested warning and imagery states, all nine keyboard journeys, deferred reference downloads and the remaining matrix. The existing 14 px atlas heading token remains in use.
  - H2 moved 18 dated evidence folders to the verified `evidence-archive` ref. The [documentation index](docs/INDEX.md) pins their original paths, and `docs/` uses about 95 MB on disk.

## Coastal forecast and land-cover evidence · 15 October 2026

> **Code playbook:** `BEST-PRACTICES.md` in this directory — 16 cross-project code rules every codebase follows. Read on first open.

Plan: replace the duplicated Ciliwung visual claim with a distinct dated live cutoff receipt; acquire an anonymous BMKG Priok coastal forecast and a bounded WorldCover 2021 crop; admit only validated source fields; update bilingual Research and catalogue; run the canonical release and live verification. Invariant: observed levels, publisher forecasts, land-cover classes and user assumptions retain separate datums, dates and meanings. No tide-to-river join or land-cover-to-runoff coefficient is invented.

Design read: a resident compares water evidence in the existing map without losing screen space. Reference: Vignelli's 1972 subway diagram, with distinct named systems meeting at a place. The map remains dominant; new context lives in the existing on-demand waterways evidence panel and Research methods/inventory. Existing Universa/Source Sans typography, Palette 267, compact masthead, gutter alignment and all live layers remain. Scientific WorldCover class colors retain their publisher meaning rather than becoming interface accents. Existing evidence rows use the current hierarchy and line weights; no new permanent bar.

Admitted: BMKG XJ001 anonymous coastal JSON, fixed-port bounded Worker adapter and separate dated tide/wave table; unknown datum remains null and no river/terrain join is made. Full native WorldCover 2021 crop has 16,128,000 classified cells in [106.65,−6.4,107,−6.08], no nodata, 10 m native/20 m nearest display. Optional overlay has the full ESA/Copernicus credit, native-cell class table and fixed bounds. Raw crop and every display pixel are verified offline. Image failure is retryable, the control resets, source listeners/timers clear on exit, and forecasts change to dated evidence at expiry. Browser testing caught MapLibre ImageSource rejecting attribution as a source property; full credit moved to the visible legend, and the actual raster now renders. A scoped hidden-button rule must beat #atlas-lens-body's display rule.

Source ledger now has 57 contracts: 38 integrated, 13 candidates, 2 blocked, 4 registration-required. BBWS Higertech river/rain active timestamps contradict UTC/WIB and remain candidates, with no guessed time repair. Copernicus Jakarta tile Range access is proven; elevations are not admitted as calibrated bare-earth terrain. New Research methods/inventory explain these distinctions in both languages. Ciliwung evidence shows the distinct live Depok −6.400539 location and southern corridor; the historical duplicate file paths remain unverified. Collection artifacts: water_candidates → WATER-CANDIDATE-PROBES; terrain_satellite → TERRAIN-SATELLITE-PROBES; ciliwung_receipts → CILIWUNG-CUTOFF-RECEIPT. Parent reviewed raw fixtures and assembled the integration; independent reviews found the image-failure and expiry gaps, fixed before release.

## Public-data twin and research coverage · 15 October 2026

Expanded the dated source ledger to 56 contracts (36 integrated, 14 candidates, 2 blocked, 4 registration-required), with native English/Indonesian names and limitations, CSV parity and a searchable on-demand Research ledger. Methods now state scale, time, vertical datum, combination versus computation, place-distance logic, evidence exports and geometry limits. The colleague report supplied this turn concerned Kuala Lumpur; its leads were verified independently for Jakarta and the Jakarta palette was preserved.

Admitted 60,714 official micro-drain lines from 60,718 publisher records, retaining raw pages, count reconciliation and four explicit geometry exclusions; served as a 15.7 MB PMTiles archive at zoom 11–16. Added 65 official polder references with one publisher-invalid polygon flagged, not repaired. Neither network supplies capacity, operational status or hydraulic direction. Official references survive independent OSM and gauge-reference failures. The source audit records the insufficient citywide terrain coverage, local datum/tide gaps, registration and license boundaries; it does not claim every public dataset is exhausted.

Added corrected daily VIIRS Black Marble, explicitly historical 2016 night lights, VIIRS Deep Blue aerosol and OMPS 380 nm absorbing aerosol index, each with sensor-specific resolution, dates and interpretation limits. Local reference search and a bounded GeoJSON evidence selection live inside Quick jump, adding no permanent bar. Whole exported geometry determines GeoJSON bbox; the viewport is separate metadata. Invalid/nonfinite geometry is rejected and future air timestamps count as stale. Browser search Monas resolved Medan Merdeka and downloaded a parsed 17-feature GeoJSON. Full tests, typecheck and local verification passed before release; final live receipts follow separately.

Final live receipts: feature commit `6743927`, build `jakarta-atlas-20261015-1792075898-6743927`, Worker `62760e3a-e6fa-4261-a19c-093f4d7b4f35`, stamp commit `4068c50`. Typecheck, all 25 test suites, 12/12 local verification, three consecutive exact-byte probes on both hosts, atlas/dashboard smokes and complete remote official-network archive SHA256 verification passed. API smoke reports 14/16 with no hard failures; air quality and rainfall returned Worker-egress 503 envelopes with browser fallback, while air timeline explicitly reported unavailable (its outage contract passed). Do not describe all feeds as available. The 15,716,446-byte drain archive hash is `2ee9f788caf73696d3d1d906fb3af43dcb3f484d3060e6cc05646c1e69ec4d70`.

Live browser proof covers desktop waterways, Indonesian Research search (drainase: 2/56), and phone shell at 390 × 844 with a 23 px masthead and 390 px document width when Menu is closed. The open-Menu overflow recorded earlier on 15 October is closed: the phone section drawer was anchored at `left:0` with `min-width:180px`, so at 390 × 844 it ran from x=217 to x=397 and pushed document width to 397 px. It now anchors to its trigger's trailing edge with `width:min(180px,calc(100vw - 16px))`, measuring x=85 to x=265 at document width 390. Measured before and after on the same build with the browser cache disabled; `scripts/measure-phone-overflow.mjs` re-derives the geometry over CDP and `scripts/test-phone-menu-overflow.mjs` fails if the trailing anchor, the viewport cap or the 21 px masthead row is lost. Screenshots: `docs/TWIN-WATERWAYS-LIVE-2026-10-15.jpg`, `docs/TWIN-RESEARCH-PHONE-LIVE-2026-10-15.jpg`, `docs/TWIN-PHONE-LIVE-2026-10-15.jpg`. No calibrated hydraulic forecast or exhaustive public-data coverage is claimed.

## Place context · 15 October 2026

Design read: a resident places Jakarta's public references around one location, with the map dominant and detail requested. Reference: Vignelli's 1972 subway diagram, connecting a place to useful systems through short named choices. The existing Console register, Universa display face and compact bar heights remain; the dialog uses a 2 px header rule and 1 px reference rows. Invariant: proximity describes geometry only; it never proves drainage connectivity, flood protection, facility capacity or current conditions.

Around here opens a native keyboard-accessible dialog from the map centre or a selected building/landmark. It lazily joins four existing attributed public datasets within 5 km, returning up to three nearest features per source. Waterway distances use the nearest mapped line segment, not the nearest vertex; point references use great-circle distances, rounded to 10 m. Polygon waterbodies are excluded from this line-distance view. The dialog preserves observation-date unknowns and retrieval dates, with independent failures/retry and a 12 s abort bound. Source geometries and dates remain unchanged. Buttons open the existing water readings, satellite-water and air/wind views; each keeps its original model/source resolution. A marker and selected reference can be cleared. No personal geolocation, new provider, calibration or predictive capability is introduced. This is a place-centric step toward a public-data research twin and remains a Pilot.

# Jakarta dashboard release · 11 October 2026


Final receipts: feature commits `f3f6c14`, `f985b19` and `082bbad`; final build `jakarta-atlas-20261015-1792048138-082bbad`, Worker `c5f3bed1-6f16-43f9-a9ce-efb3769cd884`. Full tests, typecheck, 12/12 local verification, three consecutive exact-byte probes on both hosts, atlas/dashboard smokes and 16/16 API checks pass. The lazy place module also matches live byte-for-byte (SHA256 `f63f461a945db798f3eeba2e8a30a949285e660404a3cddb482eb5e37489d115`). A deliberately stalled source test confirms three completed references survive the deadline; malformed geometry is skipped. Source data stays intact while identical name-and-geometry rows occupy one display slot.

Live 3D verification exposed a displaced ground-plane click behind Autograph Tower (>900 m from its footprint). The inspector and place handoff now use a validated source-footprint reference coordinate, not an entrance or surveyed address. Executed tests use the actual tower geometry; the same live screen click now shows `-6.19878, 106.82105` in both views. Verified lesson: `Scars/Debug-Logs/2026-10-15-anchor-3d-building-inspection-to-source-footprint-coordinates.md`. Desktop English and phone Indonesian views were visually inspected; phone root is 390 px wide with no horizontal overflow, 390 px map frame and unchanged 23 px masthead. Escape/focus return, repeated entry, result map focus and air-lens handoff were exercised. Proof: `docs/PLACE-CONTEXT-LIVE-2026-10-15.jpg` and `docs/PLACE-CONTEXT-PHONE-LIVE-2026-10-15.jpg`. Real first-time-user testing remains unperformed; no calibrated inundation or pollutant prediction is claimed.

## Shipability and Bayer typography · 14 October 2026

Reconciled the prior committed river/air release and the pending NASA/forecast additions. Three assigned agents completed adapter hardening, Research/inventory and source-catalogue work; the parent reviewed and integrated the client behavior, typography and release checks. Owner explicitly chose the free CTAN Universa implementation after confirming Herbert Bayer's Universal.

Human task: a resident or researcher opens a phone link to compare dated city evidence and inspect assumptions. Chosen composition keeps the dominant map and compact controls, with methodology/profile in the existing Research modal; a simultaneous map/research split would spend permanent viewport space on secondary reading. Universa Civic is a 6.7 KB self-hosted GPL-2.0-or-later conversion of Christian Holm's CTAN Universa medium-upright specimen, with original source archive, full licence and conversion script distributed. Headings/navigation use it; Source Sans 3 retains long evidence and numeric reading. It is the owner-selected free implementation, not P22's commercial revival or an exact Bayer original. All earned maps/charts, compact masthead, aligned gutters, bilingual profile and Kiki dedication remain.

NASA FIRMS CSV is schema/size/row/date bounded, rejects blank coordinates and impossible times, admits only 24-hour regional detections and preserves unknown FRP. NOAA-20 true-colour uses the correct JPEG path and has no invented numeric legend. Regional haze permits zoom 4 while active and restores the city zoom floor 9 on exit; detections start disabled and load on demand. A hot pixel never becomes a confirmed fire or a pollutant source attribution. Selection shows precise red coordinates/acquisition time. Air forecast hours are bounded, sorted and deduplicated. The wind illustration explicitly uses 1 real second = 1 scenario hour, stops at six scenario hours, keeps dates in its two-day table, has a retryable failure, aborts on exit and avoids stale callback/listener reuse.

Stale-only hydrology preserves dated station evidence in a validated structured 503 envelope rather than discarding it; current counts stay zero and the response remains no-store. Research's five source states, independent manifest inventories, correct 0–100% pump coverage and legal/source notices survive missing chart feeds. Source catalogue JSON/CSV has 35 records, exact asset hashes and explicit integrated/candidate/blocked states. PetaBencana polygon probe returned a 2024 observation, retained as stale candidate; ridership/budget pages are reachable but no unverified numerical exports are presented as integrated. Original scenario-source schematic description stays alongside the mapped-route metadata.

Local receipts: typecheck, all contract suites and 12/12 verification pass; font regeneration produced identical SHA256 twice; actual 390 px Research and desktop typography inspected. NASA adapter returned 11,463 admitted regional detections on the local probe. Real-user/fluent-human review has not been performed. Canonical release and live receipts follow below.

Final live release: `jakarta-atlas-20261014-1791990078-2d6dde4`, Worker `2da73d0d-ff93-431b-9bca-9ebce370532c`. All required gates passed, including frozen release inputs, three consecutive exact-byte probes on both hostnames, atlas/dashboard smokes and API envelope checks (15/16 API readings available; rainfall Worker egress returned 503 with the existing browser fallback). Live air pane displays 48 dated model rows and explicit units, retaining air while invalid/unavailable wind stays null; no wind transport is assumed in that state. Live regional haze visibly renders the thermal points above satellite imagery. Repeated scenario entry/exit is corrected to remove label layers before their shared station source; the runtime fake now enforces MapLibre's reference rule. Cached thermal evidence seeds source creation and is raised above later raster layers. A general evidence refresh delegates to the air controller instead of erasing it. Phone masthead remains 23 px and document width exactly 390 px at the tested viewport. Screenshots: `docs/RESEARCH-UNIVERSA-LIVE-2026-10-14.jpg`, `docs/RESEARCH-UNIVERSA-PHONE-LIVE-2026-10-14.jpg`, `docs/HAZE-LIVE-2026-10-14.jpg`, `docs/AIR-TIMELINE-LIVE-2026-10-14.jpg`. External map glyph requests can return 404 and use MapLibre's local fallback; no claim of zero provider warnings. This remains a Pilot, without calibrated hydraulic inundation or pollutant dispersion.

## Shared text alignment · 12 October 2026

Modal toolbars, detail bodies and explorer panels share a 12 px reading gutter. Project disclosures and unframed search results no longer add stray 4/12 px indents. Native selects use the same text inset as search fields, with a CSS chevron retaining the selection affordance. Rails use the same 8 px edge as compact chrome; atlas evidence context/body share one gutter. Existing intentional framed insets, content, languages and slim bar heights remain. Live research bounds verified at desktop: toolbar/body/project row x=103, search/select text x=116; at 390 px: x=30 and x=43 respectively. Visual receipts: `docs/ALIGNMENT-DESKTOP-2026-10-12.jpg`, `docs/ALIGNMENT-MOBILE-2026-10-12.jpg`. Canonical clean-checkout release passed typecheck, verification, all test suites, exact-byte convergence and live atlas/API/dashboard smokes; build `jakarta-atlas-20261012-1791823836-a2cd5f3`, Worker version `19d1a963-0002-45b2-85db-8b1b0803a83e`. Unrelated dirty insight-runtime test was preserved and excluded from the release checkout.

## Landmark authoring exploration · 12 October 2026

`docs/landmarks/README.md` records the img2threejs evaluation and a reusable city asset/admission contract. Pinned upstream v2.0.0 commit `a669e9a97cea4452b1c2310c5cca6aa0f6657c1f`; 38 budget/target-resolution tests passed in an isolated checkout. Recommendation: offline authoring, first Monas pilot, real metre constraints and source footprints preserved. HCMC already contains landmark GLBs and needs its own renderer adapter. No reconstructed asset or runtime integration was produced by this exploration, and no application deploy is needed for these documentation changes.

Dedicated to Kiki Yunita of the Jakarta Investment Agency. The dedication is stated in the dashboard footer, the atlas footer and the README; `scripts/test-release-contract.mjs` fails if it is removed from any of them.

## Version 1.0.0 · 11 October 2026

Released as `v1.0.0` on `main`. Version is one value stated the same way in four places — `package.json`, `ATLAS_VERSION` in `src/index.ts` (`/api/health` and five `/api/atlas/*` payloads), `DASHBOARD_VERSION` in `public/dashboard.js` (the footer shows `v1.0.0 · <build tag>`), and the release contract test that fails when any of them drifts.

Maturity tier: **Pilot**. It is live at a public domain, bilingual, with automated gates on every release and {source, tier, date} on every number. It is not Production and not Contract, because: Open-Meteo throttles the Worker (the client refetches from the visitor's browser), no measured air network or live transit/congestion source is wired, flood stations publish official thresholds rather than readings, and the building archive is an Overture snapshot with mixed height sources. The gate that would move it up is a keyed weather plan or a measured source, not more code.

Release order is fixed: `npm run release` runs typecheck, verify, every test suite, deploy, and then all three live smokes against the deployed bytes before the tag is written. A tag is never written on a red gate.

Active source repo: `Nonarkara/jakarta-dashboard` (private). Local checkout: `/Users/nonarkara/Projects/dashboards/Jakarta-dashboard`. The original atlas repo was forked with its full history; all atlas interactive content is preserved.

Dashboard `/`, full atlas `/atlas`. The deployed Worker deliberately retains `jakarta-3d-atlas`, its account, custom domain and R2 archives. Only this new dashboard repo should deploy to that Worker now. Asset HTML canonicalization is disabled because the Worker routes root/atlas to different HTML files; otherwise `/atlas` redirects to root and embeds the dashboard recursively.

Console register. Design read: a Jakarta research desk with one dominant map and aligned observation/official-bulletin rails. Reference: existing HCMC operations layout and Vignelli's 1972 subway diagram. Main divisions 2px, local rows 1px. Named batik palette exception and three appearance modes are retained. Mobile map appears before supporting rails. Language/theme/selection changes never remount the iframe.

New live data: five verified BMKG `adm4` locations (Kemayoran, Penjaringan, Cengkareng Barat, Tebet Timur, Pisangan Baru); BMKG regional weather alerts and national latest earthquake; aggregate PetaBencana reports. Static prepared data: 240 operator GTFS routes, 8,091 source stop rows; 678 public health and 3,525 school reference points. Store source dates and licenses in assets/ledger. No measured air network or live transit/congestion source is claimed.

Air adapters now require UTC offset zero and a returned model grid within 35 km (global CAMS grid); weather allows 20 km. These limits accommodate gridded output while rejecting the audited 44 km shift. Source coordinates remain separate from requested samples. Tests cover nonzero offset and shifted location. Building identity/provenance improvements from the audit remain a later data rebake; existing archive was preserved.

## Original atlas context (retained)

# JKTx atlas (Jakarta)

Ported 2026-10-10 from `hcmc-3d-atlas` at commit 7695ff9. Same engine, same
house rules, Jakarta data. Read `hcmc-3d-atlas/context.md` for the shared
design history; this file records what differs.

## Live values

- Worker: `jakarta-3d-atlas` on account `74ad6bf8dfaaccf82de6f0847f7d2d54`
- Domains: `jakarta.nonarkara.org` (custom domain), `jakarta-3d-atlas.drnon.workers.dev`
- R2: bucket `jakarta-tiles`, keys `buildings/jakarta-v1.pmtiles`, `buildings/jakarta-waterways.pmtiles`, `networks/jakarta-official-drainage-v1.pmtiles`
- Repo: `github.com/Nonarkara/jakarta-dashboard` (private). `Nonarkara/jakarta-3d-atlas` is the retired fork: never deploy from it (its wrangler.toml now names a route-less Worker).
- Bbox: 106.65–107.00 E, 6.40–6.08 S (DKI mainland; Kepulauan Seribu excluded). UTM 48S, EPSG:32748.
- Google 2.5D manifest cell `2f` (EPSG_32748, 2023); GHSL tile R10_C29.

## Register and palette

Console register, same as HCMC. Palette is batik: indigo ground (#0f1b33),
limestone text (#f1e7d0), soga gold accent (#d8a24a) in dark; limestone paper
with indigo text and soga brown (#7a3e1d) in light. Chosen so the two cities do
not read as the same product with a different label. Contrast is enforced by
`scripts/test-theme-contract.mjs`.

Language: Bahasa Indonesia default, English complete. Catalog in
`public/translations.js` (`window.ATLAS_ID`), keyed by English source text.

## Conserved invariants

- Building heights are real metres; `scripts/verify-local.mjs` fails on any
  multiplier, including one hidden in `HEIGHT_GET`.
- Every height carries its source (`hs`): measured, floors, google, ghsl, estimated.
- Missing data is never an all-clear and never a zero.

## Landmark decision (2026-10-10)

Curated landmarks are only Autograph Tower (OSM outline, CTBUH 382.9 m) and
Monas (OSM's 28-part model, 132 m). Jakarta OSM tags real heights on most
towers and maps Gama Tower as stepped parts, so the Overture bake carries them
as measured heights. Curating one published height over a whole outline was
wrong here: Gama's outline is its 22 m podium; Istiqlal's and the Cathedral's
published heights belong to a dome and spires, not the whole footprint.

## Removed from the HCMC build

VNTT sensors, simulated buses, the HCMC dashboard proxy (scoreboard, incidents,
traffic flow, risk score), and the hand-sketched flood zones. No Jakarta open
source replaces them. Air quality now reads Open-Meteo / CAMS directly at five
sample points (one per kota).

## Maturity

Public demo (T0/T1). Buildings are an Overture snapshot with mixed height
sources; rail is OSM as mapped; weather and air are model estimates. Not an
official warning surface: the watch strip points to BMKG and BPBD DKI Jakarta.

## Known upstream limit (2026-10-10)

Open-Meteo answers 503 to the Worker (shared Cloudflare egress is throttled;
HCMC's Worker sees the same). `/api/atlas/rainfall`, `/api/atlas/air-quality`
and the watch's place values therefore read "unavailable" server-side. The
client fetches the same provider from the visitor's browser with the same
gates (rain table, rain lens, watch strip, AQI layer), so the page shows
values. `scripts/smoke-atlas-api.mjs` reports this as a warning, not a
failure. A keyed Open-Meteo plan would remove it; none has been bought.

## Jakarta local identity and CRM · 11 October 2026

This supersedes the earlier batik colour interpretation. The user explicitly requested Palette Design Core, a more local colour/type combination, and CRM Jakarta integration. Read `docs/JAKARTA-DESIGN-AND-CRM.md` for source evidence, the full type brief and access limits.

Palette/Wada plate 267 is source-verified in the local Palette catalog: Cream Yellow #fdbf68, Yellow Orange #f99d1b, Benzol Green #00978d, Blue #006eb8. Production tokens adapt the relationship, not the exact book inks or official Jakarta brand swatches. Blue-derived neutral carrier 80%, bounded green masthead/CRM field 15%, warm yellow/orange action pointer 5%. Jakarta's official MENOR colour meanings supply the local interpretation. Semantic rain/AQI and provider legend colours stay independent of the brand. The accent exception is named, load-bearing and approved by the user's palette request.

Type: self-hosted Plus Jakarta Sans (Tokotype, city identity commission; OFL 1.1), body/controls 14px, supporting text 12px, main heading 28px; real variable weights and tabular figures. The font-role exception replaces system UI/mono body with a script-appropriate city family. No decorative textures, rounded corners, gradients or shadows. Design read: a Jakarta civic observation desk with one dominant map and clear paths into city reporting. References: +Jakarta, TransJakarta and CRM; Palette's Bauhaus/Bringhurst interpretation. Dials 4/2/6. Existing features and map instance remain.

CRM monthly viewer URL is taken from the first-party monthly page. Viewer loads only on user action, has a close control and direct official fallback. Official daily/monthly/kelurahan/map links and reporting guidance are provided. No citizen identity/text/photo collection and no private API/report replication. CRM counts are not presented as locally fetched or live. The homepage/other pages timed out during investigation; no uptime claim is made. CSP allows only the two Google report hosts in addition to same-origin frames.


## Dense map workbench revision · 11 October 2026

The user's rejection of the type and nested hero scrolling supersedes the earlier Plus Jakarta Sans choice. Use self-hosted Adobe Source Sans 3 (SIL OFL), 13px body / 11px metadata on desktop and 14px / 12px on phones. The embedded atlas is a bounded viewport, not a second page: lenses, evidence entry and map form a fixed grid. Tools, environment, data and attribution remain inside an explicit evidence drawer. Standalone atlas keeps its page. Desktop map action strip uses 30px controls; coarse pointers retain 44px targets. Preserve every provider tier and date; density is spacing and hierarchy, never dropping provenance.


## Bounded hero and detail popups · 11 October 2026

The user's explicit request to stop page bleed replaces the long scrolling dashboard. Default shell occupies one viewport: header, map/desktop readings, slim footer. Weather detail, transit, civic facilities, CRM and Sources are native modal dialogs opened by nav buttons. Original content and IDs remain. Close/Escape restore focus; selecting a map overlay closes a popup to expose the map. At phone/tablet width, weather observations and warnings move into their accessible dialogs, never disappear. Map drawing and its source drawer are unchanged.


## Jakarta Satu 3D patterns · 11 October 2026

Observed public source: https://jakartasatu.jakarta.go.id/geoportal/peta/3d. Adopted place search, height/type filters, legend and reset-view jobs in a bounded Explore popup. Improve with explicit source-tag grouping, height-provenance filtering and checked viewport counts (rendered simplified footprints, not a census). Loading/failing map data produce no numeric count. Keep height geometries unchanged. Landmark parts filter using the tallest published part per name. No official land-use attributes, meshes, RDTR geometry or proprietary scene assets were copied; official 3D/RDTR links remain available for comparison.

## Official portal imports · 11 October 2026

Data kota dialog adds 37 JIC project proposals (9 sectors; 31 publisher point coordinates, 2 duplicate coordinates quarantined, 4 without points), 154 Satpol PP flood-prone reference rows for 2024 aggregated into 104 kelurahan-period groups, five JSC planning-document records plus two selected facts from the 2023 annual report, and Bappeda top20/2045 planning target. Current Pantau Banjir water/pump feed timed out and is explicitly not imported. Existing CRM report retained.

Green-space selector adds 5,842 valid polygons from Jakarta Satu model_gab_rth (5,847 source records; one out-of-region, four null/empty geometries withheld). Categories decoded from public field domain; no staff/certificate fields. These are reference inventory, not all publicly accessible parks. No area totals. Single selected polygon goes through existing overlay bridge; building, rail, flood and environmental layers unchanged. Popup data loads on open; 3.8MB green inventory loads only on selection. New official-data.js participates in version stamping and exact edge-byte smoke. See docs/OFFICIAL-PORTALS-2026-10-11.md for contracts and refresh limitations.

## Native Bahasa Indonesia / English interface

A visible language action in the compact masthead and each native popup switches the same host/atlas preference without remounting the iframe. Both language storage keys are synchronized; same-origin embedded atlas initializes from its host, and standalone links carry `lang` in both directions. Loop guard ignores identical language acknowledgements. Data kota is labelled Riset / Research. Research metadata uses a reviewed presentation glossary (`reference-language.js`) for planning titles, proposed cost/area/start text, local numbers, and public facility categories; source snapshots, units, proper names and original documents remain intact. Research query, sector/topic and expanded project rows survive switching. Accessibility names/placeholders switch alongside visible labels. Original publisher-hosted CRM reports/PDFs retain their publisher language.

## Banjir / Flood desk · 11 October 2026

A ninth nav popup, `flood-dialog` ("Banjir / Flood desk", nav label bilingual), couples the live official signals the dashboard already holds (BMKG warnings, the five-point BMKG rain forecast, PetaBencana report counts, latest earthquake) with a dated Jakarta Satu monitoring-network bake from `scripts/prepare-flood-network.py` (`npm run prepare:flood`), served as `public/flood-data.js` + `public/data/jakarta-v1/{awlr,arr,pumps,situ,risk}.geojson`, `population.json`, `flood-network.json`.

Content: 28 AWLR water-level stations in the catalog (25 inside the DKI map bbox carry official SIAGA 1–4 alert-threshold bands in cm, grouped by river; one station publishes no bands and says so); 56 ARR rain gauges (47 in region, with basin, city and installed year); 263 pumps, 589 floodgates, 147 reservoirs (geometry only from the FeatureServer variants; MapServer layers publish attributes without shape); 1,900 flood-risk polygons whose classes are strictly {Ringan, Sedang, Berat}, summarised per kelurahan and joined 260/260 to 2023 semester-2 population (WNI, children, elderly 60+, family cards) so the risk table can state exposure; 28 situ with official condition categories. Counts reconcile in `scripts/test-flood-network.mjs`.

Honesty rules: these services publish no observation dates, so thresholds and classes are labelled official reference, not readings; the dialog shows no live water level anywhere. Pantau Banjir timed out (45 s), PetaBencana's floodgauges topology returned empty, and both remain explicit `accessStates` with official links and checked dates inside `flood-network.json`. Upstream catchment stations outside the map bbox stay listed, named, never mapped. The 4.46 MB risk geometry loads only when a kelurahan is selected, through the existing overlay bridge. Every value keeps {source, tier, date}; the conservation law holds. The new suite in the test chain proves field allowlists, DKI bounds, SIAGA parsing, the class domain, population reconciliation and the access states; `smoke-dashboard.mjs` checks exact deployed bytes for all seven new assets and the stamped `flood-data.js` tag. Raw source captures: `data/source-evidence/flood-network-2026-10-11/`.

## Map insight lenses · 12 October 2026

Four lenses added to the atlas map beside the weather and satellite lenses, reachable in one tap from the dashboard's map. They compute from assets already baked in this project; `scripts/prepare-insight-views.py` makes no network call, so a new view never becomes a new claim. Output is `public/data/jakarta-v1/insight.json` (115 KB, one digest per input asset, plus a staleness test that fails the build).

**Flood exposure** shades each of the 260 flood-mapped neighbourhoods by the share of its own mapped land in the heavy class, weighted across classes, and lists them by residents on severe land. A neighbourhood carries its residents once: many risk polygons do not multiply the people living there, and no city-wide total is offered. Population is Semester 2 2023 and joins 260/260. The top six are Kapuk, Duri Kosambi, Pejagalan, Rawa Buaya, Tegal Alur and Semanan, which is the known coastal and northern flood belt.

**Height confidence** recolours the building extrusion by `hs` instead of by height, reusing the four theme stops so the lens introduces no new colour, and reports the share of buildings on screen in each tier. It forces 3D because a flat fill cannot carry it. Counts are simplified rendered footprints, not a census. It is about how well a height is known, not how well a footprint is drawn.

**Green space** aggregates the reference polygons per borough and states that the area is computed from published geometry rather than a publisher total. 124 rows with a blank `kota` were placed through the official kelurahan they name; 464 that carry neither borough nor neighbourhood stay unplaced and are counted, never spread. 144 polygons with no stated category are counted too.

**Flood monitoring** maps the published stations, gauges and pumps and names the gap: 106 of the 260 flood-mapped neighbourhoods have a published pump, 154 do not. AWLR and ARR records publish a city and an address but no neighbourhood, so they are never attributed to one by inference. `pumps.geojson` holds three inventories in one file — only its 263 `Pompa` rows are pumps; 589 floodgates and 147 reservoirs are counted under their own names, and all 589 floodgates publish no borough, so that figure is null per borough and the unattributed total is reported instead of a zero.

Bands are quartiles of the measured spread, not rounded constants, and are recomputed on theme change. Each panel prints its source and checked date. `scripts/test-insight-runtime.mjs` boots the real `app.js` against a fake map and drives all four lenses, proving they build their real layers, clear them on exit, and never publish an absence as a zero.

## Research paper, legal basis, builder · 12 October 2026

The Research dialog (`official-dialog`) gains three tabs beside projects, flood history and reports: how the system was built, the legal basis, and the builder. The paper tab states the five-step method, the live/dated/unavailable states with real examples, four charts computed at view time from the shipped `insight.json` and `flood-network.json` (top-8 severe-land residents, 692/1141/67 class mix, green hectares by borough, pump gap by borough), and a build inventory drawn from the loaded records. The legal tab states the demo is independent and non-affiliated, lists each source's terms from `THIRD_PARTY_NOTICES.md`, and restates the no-personal-data rule. The builder tab carries the DEPA/ASCN bio with verified links (`ascn.nonarkara.org` checked live; email and LinkedIn as given). All copy is bilingual via `data-en`; topics without source records hide the download link; `scripts/test-research-paper.mjs` guards structure, bilingual pairs, computed figures and house presentation rules.

## GIBS caps variant fix · 11 October 2026

The deploy-time NASA environment smoke failed on aerosol while all other GIBS layers passed. Diagnosis: NASA serves different `WMTSCapabilities.xml` variants per egress; the Cloudflare-egress variant writes daily layer dates with a `T00:00:00Z` suffix (`<Default>2026-10-12T00:00:00Z</Default>`, timestamped `<Value>` ranges) that the date-only regexes missed, flipping the product to unavailable. The dated-fallback logic for staged future Defaults was already correct and stays. The `Default` and `Value` regexes in `handleEnvironment` now tolerate an optional time suffix on both forms; `scripts/test-environment-contract.mjs` stages the time-suffixed variant and asserts the product still resolves to a bare day never ahead of today.

## Satu Data ISPU monthly reference · 12 October 2026

Follow-up to the audited "not yet connected" air-measurement gap. Satu Data Jakarta is a Vue SPA — its `/api/v2/satudata/...` paths return SPA HTML on the same host and the data.go.id CKAN API 404s (Next.js portal), but the dataset resource listing exposes an anonymous CSV export at the publisher's backend origin (`satudata.jakarta.go.id/backend/restapi/v1/datasets/export/…`), inspected directly: 3,501 daily rows, 13 station-name spelling variants across five stations (DKI1 Bundaran HI · DKI2 Kelapa Gading · DKI3 Jagakarsa · DKI4 Lubang Buaya · DKI5 Kebon Jeruk), coverage 2024-01 → 2025-11, categories BAIK/SEDANG/TIDAK SEHAT/SANGAT TIDAK SEHAT per Permen LHK 14/2020, plus 21 no-data days (`TIDAK ADA DATA`, never interpolated).

`npm run prepare:ispu` (`scripts/prepare-ispu-reference.py`) bakes the export into `public/data/jakarta-v1/ispu-reference.json` (tier `official-monitoring-reference`): per station, coverage window, the latest batch period (2025-11 — eleven months stale, labelled as such), monthly mean daily max, worst day with category and critical pollutant, day counts; category legend with regulation bounds; publisher, source/export URLs, sha256, the raw-evidence path and retrievedAt retained; all bake-time refusals are explicit `SystemExit`s (never `assert`, which `-O` strips); raw CSV under `data/source-evidence/ispu-2026-10-12/`.

Surfaced in the observations panel beside the CAMS model block (`#ispu-summary`, loaded once at boot like `transit.json`, re-rendered on language switch): each station as a dated-reading row whose `evidence()` stamp carries our own checked timestamp (`retrievedAt`, labelled *diperiksa*), with the publisher's batch period in the copy, plus an explicit note that batches are monthly and no-data days are never filled. The `Open-Meteo / CAMS` ledger row keeps its "US AQI is not ISPU" qualifier; a new `Satu Data · ISPU` ledger row carries the attribution and license gap; the `Udara Jakarta / BPS / BIG` row now says official ISPU ships as a monthly reference while statistics and tides remain unconnected. The conservation law holds: every value keeps {source, tier, date}; the block never claims live data; the evidence stamp carries our own checked timestamp (`retrievedAt`, labelled *diperiksa*) while the publisher's batch period stays in the copy — a date-only stamp routed through the datetime renderer would fabricate a time of day. `scripts/test-official-data.mjs` no longer pins snapshot magic numbers: it re-parses the committed raw CSV named by `evidencePath`, recomputes each station's coverage, day counts, latest batch, mean daily max and worst day, and refuses any drift between bake and source bytes; `smoke-dashboard.mjs` checks exact deployed bytes. The release gate's stamp commit now passes a pathspec (a bare `git commit` would sweep anything a parallel agent staged mid-release) and names the runner from `RELEASE_AGENT` instead of a hardcoded agent id.

## Adversarial hardening round · 12 October 2026

A fresh reviewer attacked the ISPU and insight-lens rounds. Confirmed and fixed at root: exposure-lens rows flew to a hardcoded city centre regardless of the kelurahan clicked — `prepare-insight-views.py` now bakes a bbox-centre per neighbourhood (`center` on every exposure row; the panel flies there or does not fly), pinned by `test-insight-views.mjs` (centroid domain per row) and `test-insight-runtime.mjs` (fake-map flight equals the row's centroid). The release gate's committed-work promise was time-of-check/to-time-of-deploy: the clean-tree gate now repeats immediately before `npm run deploy`, the stamp gate compares `HEAD` against worktree+index, and a POSIX-mkdir lock (`.deploy-locked`, git-ignored, trap-cleaned) serializes concurrent agent deploys — two raced and interleaved before this. The ISPU contract test recomputes the sha256 of the committed raw CSV, so the evidence bytes are identical to the ones the bake digested. The confidence lens now prints its checked date like the other three. Dead identifiers removed (`lensNote`, two phantom layer ids). The post-deploy byte check (`smoke-dashboard.mjs`) now covers every statically fetched asset: health/schools geojson, rail/landmarks/areas, and a deterministic first/middle/last sample of the 240 transit route details with status checks on the rest. Cyber hygiene sweep across the range found no secrets, no TODO/FIXME residue, no filemode changes, and docs that reconcile with shipped bytes.

## Shipability and water scenario · 12 October 2026

Water arrival scenario is a labelled historical preparedness illustration: published Katulampa/Depok/Manggarai station coordinates, BPBD 2021 approximate 3+6 hour guidance, user-adjustable time factor, independent user-assumed local gauge level/rise. Dashed straight connections are schematic, not river geometry; no flood extent/depth, measured speed or calibrated hydraulics is claimed. PDF direct access was publisher-blocked; UI records that. Published station coordinates remain red. Playback starts only on action, pauses on hidden document and lens exit, and all four scenario layers clear on exit. Monitoring now distinguishes all shared-file infrastructure kinds (263 pumps, 589 gates, 147 reservoirs). Exposure colour explanation states the 1/3/6 weighted class mix and population charts now state their uniform-density area proxy assumption. Full audit: docs/SHIPABILITY-2026-10-12.md.

BPBD public homepage table was accessible through the web reading surface on 12 October 2026, while direct automated HTTP was publisher-blocked. A dated 12-station × seven-hour observation snapshot (09:00–15:00 WIB) is prepared reproducibly from recorded numerical TSV facts by prepare-bpbd-reference.py. Flood desk shows source/time and signed cm/h level changes, explicitly not flow velocity or live feed. Do not join these values to Jakarta Satu SIAGA thresholds: local datums have not been reconciled.

## Compact map chrome · 12 October 2026

User rejected remaining top-bar/HUD real estate. Both atlas and root are now map-first workbenches. Full atlas has two compact rows (36+36px desktop, 44+44px phone), evidence in the lens row, label-sized Layers/Quick jump/City watch/Source buttons and full details on demand. Original metadata, source tables, environmental controls and footer are preserved in About/Sources; flyover lives inside Quick jump. Root map controls live in Controls; mobile section navigation uses one Menu disclosure. No permanent lower action strip or default hint consumes map height; active selection captions remain. Embedded header stays hidden. ResizeObserver only resizes for actual map viewport dimension changes, preserving camera motion through reading updates. Native focus returns to visible Controls after drawer-launched dialogs. See docs/COMPACT-MAP-CHROME-2026-10-12.md.

## Half-height phone masthead · 12 October 2026

At the user's explicit request, the root dashboard phone masthead is now 23px including its border, half the previous 46px. The existing logo, Menu, language switch and Controls remain in one row; logo geometry and vertical padding shrink together. Menu/settings contents retain their existing full-size controls. Local browser measurement at 390×844 confirms 23px and no document overflow; Menu and Controls both open correctly. Desktop remains unchanged. This is an intentional compact masthead exception to the earlier 44px top-action height.

Live receipt: build `jakarta-atlas-20261012-1791819471-7b835f7` (implementation `7b835f7`). Canonical release gates, exact-byte checks, atlas/dashboard smokes and 14/14 API checks passed. Live 390×844 DOM measurement confirms 23px masthead and no page overflow. Local English layout also fits at 320px with the same 23px masthead. Screenshot: `docs/HALF-HEIGHT-PHONE-LIVE-2026-10-12.jpg`.

## Slim map control frames · 12 October 2026

User requested tighter top/bottom button frames. Phone lens row now 24px (from 44px); map disclosure labels 24px, Quick jump outer frame 26px, zoom buttons 28px. Smaller padding retains existing labels/actions and full expanded settings. Root footer has 1px vertical padding and 11px text. Full phone atlas header is 24px. Attribution starts collapsed on demand: MapLibre 6.4.1 compact=true still initially sets open/compact-show, so setup removes these once; native tap behavior and source content stay intact. Local browser confirms 28px collapsed attribution and successful full-text expansion to 64px, with all quick destinations retained.

Live receipt: implementation `32837fc`, build `jakarta-atlas-20261012-1791819827-32837fc`, Worker `1b27fc44-e418-4a7b-9ae3-de76318ee4e6`. Full canonical release passed from an isolated committed checkout because a concurrent test edit was present in the shared checkout; that edit remains untouched. Live phone measurements: lens row 24px, map disclosure summaries 24px, Quick jump 26px, zoom 28px, collapsed attribution 28px; footer 15.20px. Screenshot: `docs/SLIM-CONTROL-FRAMES-LIVE-2026-10-12.jpg`. Desktop atlas measurements: 36px header, 28px lenses, 736px map at 1280×800; no page overflow.

## Waterways and traffic observation lenses · 12 October 2026

Dedicated Waterways & inflow and Traffic cameras lenses preserve the slim map workbench. Lazy-loaded 3,885 OSM ways add streams/drains/ditches and water-body polygons to the existing river/canal tile reference; map colours are geographic classification signals. 4,340 public camera references are clustered/searchable, with catalogue dates and unknown uptime. 21 distinct public toll HLS streams from 26 Bina Marga cards play on request through a fixed catalogue-only proxy (upstream lacks CORS); no recording or credential handling. Kilometre-only streams stay unmapped. hls.js 1.7.3 light module is self-hosted with Apache license.

Public Ciliwung gauges expose local-datum levels, while separate homepage discharge cards are publisher predictions. Future observation times are quarantined; prediction valid times stay explicit. The constant-flow volume tool is per section; no serial-station sums. Geographic sectors locate published station origins relative to Monas, not measured flow vectors. NASA MODIS water/flood classification and JAXA TE-Global model discharge/flood fraction can be overlaid as independent dated comparisons; satellite extent alone cannot confirm volume. No full-city measured inflow or precise flood hydraulics is claimed. Full source/rebuild/access contracts: docs/WATER-TRAFFIC-2026-10-12.md and THIRD_PARTY_NOTICES.md.

Local browser evidence: public JTC KM10+600 video decoded at640×480, readyState4, currentTime13.69s and paused=false; switching to water stops the player. Volume selector 31.51m³/s×1h outputs113436m³; JAXA flood-fraction selection has no page errors. Full release and live receipts follow.

Final release `jakarta-atlas-20261012-1791822639-9ca25ec` / Worker `f81b8f0f-2013-4636-8ac4-c56d61ce85f8` passes the full canonical gate. Live JTC KM19+000 plays decoded640×480 video past86s. Stream availability varies; failures show status and official fallback. Prefer tested MSE decoder over native capability hints; fixed catalogue-only media paths and transparent public request headers. Gauge layers omit optional filter entirely rather than supplying undefined. No matching gauge warning on the final build. Live58gauges/five predictions/JAXA run available; phone390×844 has no overflow. Receipts in docs/WATER-TRAFFIC-2026-10-12.md.

## Robustness, river and air release · 13 October 2026

Executed the approved plan in `docs/AUDIT-PLAN-2026-10-13.md` in order.

**Reliability.** `src/hydrology.ts` treats the cache as optional infrastructure: a cache read fault is a miss (never a 500), a cache write fault never discards fetched data, and publisher faults alone produce 503/no-store. Gauge readings carry an explicit `levelState` — fresh (≤ 3 h), stale (kept as dated evidence), unknown — and only fresh levels count as current; the three-hour ceiling is a stated trial display policy, not a provider interval. Total hydrology outage is 503/no-store, partial data keeps per-branch failure states, and a malformed-but-200 payload sets no availability flag. The water/traffic observation client bounds every fetch with a 12 s abort signal, cancels on lens exit, and offers an explicit retry on failure. The scenario stop resets both the label and `aria-pressed`; the runtime test pins start/pause/scrub/central-stop/exit state resets. All cache-fault and outage tests live in the same commit as the fixes.

**Research opens on the system explanation.** The dialog's default topic is now "How this was built", opening with the approved bilingual purpose voice (three paragraphs, MITF register: read Jakarta through its data; every measurement carries its own validity; compare evidence, change assumptions, keep the difference clear). A fourth evidence state — model & scenario — sits beside live, dated and unavailable. The risk chart translates display labels (Heavy/Moderate/Light) while publisher identifiers stay intact; the pump bar now encodes its printed coverage fraction, with presence-is-not-capacity stated.

**Mapped Ciliwung corridor.** `scripts/prepare-ciliwung-route.py` queries Overpass river/canal ways past the map's −6.4 cutoff and builds a graph from shared way node IDs. Station anchors come from `water-scenario.json` (never hand-typed); admission gates are published in `ciliwung-manifest.json`: 2 km endpoint tolerance, 3.5 km chord bound (waived only with majority Ciliwung naming), chord-relative length bounds, and a majority-of-other-named-waterway refusal that recognises the Sundanese spelling "Ci Liwung". Both station pairs admitted (Katulampa→Depok 42.5 km, Depok→Manggarai 47.7 km, endpoints 1.9–14 m from mapped nodes); the arrival lens traverses the mapped polylines by cumulative distance under the unchanged historical 3 h / 6 h timing, states the OSM source and retrieval date, and keeps the dashed schematic fallback for any unadmitted pair. `scripts/test-ciliwung-route.mjs` recomputes every gate from the shipped bytes and refuses any connector edge over 5 km; the runtime test pins on-geometry marker placement.

**Air and wind.** `/api/atlas/air-timeline` joins a 48-hour CAMS PM2.5/PM10/dust/AOD timeline with wind on exactly equal UTC timestamps, retaining both model cells' identity, the 0.4°/~45 km resolution and the interpolated-hourly caveat; nonzero UTC offsets, grids beyond 35 km (air) / 20 km (wind), unit mismatches, timestamp mismatches and empty windows all fail to 503/no-store, and out-of-range values stay null. The lazy `air-timeline.js` lens renders the compact 48-row table with model provenance, plus a user-started uniform-wind transport illustration: bearing = wind FROM + 180°, distance = speed × elapsed, live red coordinates, no derived concentration or plume width; it stops on button, lens exit and hidden document. `scripts/test-air-timeline.mjs` proves the validation, outage and transport math.

Shipability leftovers folded in: the transit-detail smoke sweep now aborts on a 15 s timeout, brand/loader/vendor/maplibre bytes are exact-checked, the deploy lock prints its recovery path, and the "dead" logo-set deletion was refused — THIRD_PARTY_NOTICES names it as retained owner artwork.

## Haze operational layer and simulation roadmap · 14 October 2026

The compatible haze simulation is live: the haze lens couples NASA FIRMS NOAA-20 thermal detections (24 h window, schema/bbox/freshness-bounded), VIIRS true-colour imagery, the 48-hour CAMS timeline with piecewise wind transport, and the official DLH ISPU record. The transport illustration now follows each modelled hour's wind in turn — distance = that hour's speed × one hour along its downwind bearing — and an hour with unknown wind pauses the marker instead of assuming calm (`windTrajectoryPoint`, pinned by `test-air-timeline.mjs`: dogleg hours bend the path, uniform hours reduce to the straight bearing, all-unknown stays at anchor). The DLH baseline renders beside the model through the same single-source `ispu-reference.json` the observations panel uses, now carrying 115 station-month aggregates (median/max PM2.5 ISPU, category counts, unhealthy days) recomputed by the contract test against the raw publisher CSV. The haze evidence keeps its law: a hot pixel is never a confirmed fire, transport is never a trajectory of smoke, model output is never ISPU.

**Simulation roadmap, tiered by compatibility.** The heavy open-source engines — Delft3D FM, LISFLOOD-FP, SWMM, HEC-RAS for flood; WRF-Chem, CMAQ, FLEXPART/HYSPLIT for haze — need terrain, bathymetry, discharge boundaries, emission inventories and compute that a static-asset + Worker civic dashboard does not have, and the conservation law forbids fabricating their outputs. They stay the later, separately reviewed offline path (SFINCS/Delft3D for calibrated hydraulics; WRF-Chem/CMAQ for chemistry; FLEXPART/HYSPLIT for source attribution), with results entering this dashboard only as dated, sourced reference layers. What ships in-browser is the operational layer above — satellite detections, model forecasts, official baselines and labelled illustrations — each carrying {source, tier, date} and never silently interpolating an unknown.


## Coastal and land-cover release · 15 October 2026

Shipped `f3aaefc` + `fb71a01`, stamped `f9c6a4d`: `jakarta-atlas-20261015-1792080484-fb71a01`, Worker `cf054454-7a55-449d-bcc4-2728192d6cd1`. Canonical release exited 0: typecheck, 12 verification checks, 29 test scripts, three consecutive exact-byte probes on both hosts, atlas/drainage/water-context/dashboard smoke gates. API smoke 14/16 with no hard failures; Open-Meteo air-quality, rainfall and air-timeline returned explicit 503 envelopes, with existing browser fallback. Additional npm axiom-audit command was unavailable (registry 404); project design/language/mobile checks passed. First pre-deploy attempt exposed a test data-URL import harness mismatch; fixed in three test loaders before successful release.

Priok BMKG port forecast now has a bounded, revalidated adapter and bilingual on-demand evidence: publisher times, red WGS84 port coordinates, tide/wave units and unknown vertical datum; forecast remains separate from river gauges and terrain. WorldCover 2021 is an acquired, reproducible rectangular Jakarta crop: 16,128,000 native cells at nominal 10 m, optional nearest-neighbour 20 m image, full attribution and native composition counts. This is historical land cover, not current flood extent or a runoff estimate. Catalogue is now 57 contracts: 38 integrated, 13 candidate, 2 blocked and 4 registration-required. Public BBWS Higertech river/rain endpoints remain candidates because active timestamps contradict their WIB labels by seven hours; terrain/datum/capacity/operations/calibration remain open work. Copernicus DEM public range access was verified, not a completed terrain acquisition.

Live browser inspected desktop WorldCover image and legend, plus 390×844 Indonesian coastal disclosure and Research method text. Atlas page width 390, forecast table width/scrollWidth 340; Research page width 390, dialog width 356. Screenshots: docs/WORLDCOVER-LIVE-2026-10-15.jpg, docs/COASTAL-PHONE-LIVE-2026-10-15.jpg, docs/WATER-RESEARCH-PHONE-LIVE-2026-10-15.jpg. Viewport override reset. Distinct Ciliwung cutoff receipt and screenshot are in docs/CILIWUNG-CUTOFF-RECEIPT-2026-10-15.md; no historical screenshots deleted and reported old duplicate paths were not independently located.

## Synoptic, haze, wind and the real-estate lens panel · 16–17 October 2026

Shipped `170b422`, stamped `43228a2`: `jakarta-atlas-20261016-1792184959-170b422`. Canonical release exited 0 — typecheck, 12 verification checks, 35 test scripts, and `smoke-atlas-api.mjs` 37/37 against the deployed bytes with no hard failures. Live smoke grew 31 → 37 checks as the synoptic contract was added.

Five capabilities landed on 16 October, each with its own guard suite: a regional synoptic layer for the rain lens (`/api/atlas/synoptic`, 25-point Open-Meteo grid — MSLP plus 850 hPa wind — with marching-squares isobars, an interior-node low centre, real-kilometre arrows, an hour scrubber and a bilingual panel); a flood-monitoring "coverage" lens that switches between radar, satellite water, IMERG and Himawari with a 24 h forecast row and explicit non-all-clear wording; haze transport that forward-advects a parcel through the real 850 hPa field hourly and stops at the data edge with a reason; a `/research` page whose figures are computed from shipped data; and an animated 10 m wind field for the air lens. The lens opens on radar and flies to zoom 7.2 (≈900 km across — wide enough to hold a low-pressure system, and the same frame the synoptic grid was requested over), and the evidence panel opens on desktop. Note that the map constructor declares `minZoom: 9` while the rain lens flies to 7.2; in practice the regional frame renders and the field draws, so the constraint is not clamping that flyTo. Worth knowing before anyone "fixes" one or the other.

**The map is the product (Dr Non, 16 October).** The evidence popup was 520 px wide at 1600×1000 — 22.6 % of the map — and sat hard against the lens row. It is now 380 px, opened 56 px below the row. Measured live: 380×792 at y=120, 17.3 % of the map, with 28 px of content scrolled out instead of 228 px. The lesson recorded in code: `#atlas-lens-body` is `position:static` inside `.atlas-lens-popup` and only ever fills it, so its `width`/`top`/`right` were dead declarations that read exactly like they placed the panel — that is how a previous 520 px narrowing passed its own test and shipped a no-op. The base body rule now carries no geometry and the guard forbids it growing any again.

Screenshotting the narrowed panel caught what the geometry assertions could not: `.synoptic-facts` sizes its label track to the label, so "Lowest in box (edge or open, not a closed low)" starved the value track to its longest word and the pressure/tendency pair wrapped to nine lines. In the rail the label now sits above the value, which is also 88 px shorter. `.lens-row` was never affected — it uses `minmax(0,1fr) auto` and held at 380 px — so the fix is scoped to the one list that squeezed, and the 520 px embedded popup keeps its two-column form.

**Isobar interval: 1 hPa, stated in the panel.** Mid-latitude synoptic charts run 4 hPa. Measured on the live payload, this box's sea-level pressure spreads 4.2–7.8 hPa *within a single hour* (mean 5.95 over 48 hours), so a 4 hPa step draws one contour or none. The fine step is not interpolation noise: perturbing one grid cell by 0.3 hPa of model noise moves the 1 hPa isobars 1–3 km across a 710 km box, the same order as the 2 hPa set. The panel now names the interval and says the lines show trend across a ≈174 km grid rather than measured pressure along a line; the spacing is read from the payload, never typed into a sentence. Isobars do not draw above zoom 8.3 — a 174 km grid cannot imply street-level accuracy.

**Known visual characteristic: the isobars are angular, and that is the grid, not the interval.** The perturbation test proves the 1 hPa lines are *stable*; it cannot prove they are *smooth*, and they are not. The synoptic grid is 5×5 nodes. Measured on the live hour `2026-10-17T03:00Z` (spread 5.90 hPa), 1 hPa yields 6 levels / 6 lines of which **3 are closed loops with only 3–7 vertices** — small polygons hugging individual cells, which is what reads as rectangles and boxes on the map. At 4 hPa there is 1 such loop of 5 vertices; at 2 hPa, 1 of 3–6. So the finer interval makes the artefact more visible (3 loops instead of 1) but does not create it. Smoothing the isolines would draw curvature the 174 km grid does not resolve, and dropping small loops would hide real structure; both would trade honesty for looks. The honest fix is a denser grid, which is a provider change, not a rendering one. Left as-is and recorded here so the next reader does not mistake it for a new bug — or try to "improve" it.

**A source-text match is not a test.** Two independent contributions shipped "regression tests" of the form `assert.match(src, /const ISOBAR_STEP_HPA = 1;/)` and a regex over the population literal. Those pass if the literal sits in a comment, in dead code, or in a constant the renderer never reads. Both are replaced by tests that drive the real module — `isobarLevels()` and `particleBudget()` are exported for exactly this — and seven mutations now fail correctly, including the one that proves a *value* test cannot see a renderer that stopped calling the function. Two of the compass guards also failed to bite at first: one matched the function signature rather than the call site, and another proved the label interpolated `${tail}` without proving `tail` came from the valid time. A trailing `;` in the pattern is what separates a call site from a definition.

**Cited identifiers must be resolved, not read — and S3DB `building:part` ways are mapped spatially inside outlines, not only as relations.** Every OpenStreetMap id in one contribution's landmark proposal was wrong: `relation/1961208` returns 404, two return 410 Gone, `relation/6347898` is `natural=water` (a lake), and `way/38743781` — offered as Wisma 46 — is "Avenida Manuel Belgrano", a street in Buenos Aires. Verified replacements are recorded in `BEST-PRACTICES.md`: Wisma 46 `way/334982528` (261.9 m, OSM-tagged, with 3 stepped S3DB `building:part` ways inside: `way/369448294` at 169.6 m, `way/849992573` at 230.0 m, and `way/880335130` at 261.9 m), Treasury Tower `way/513330873` (280 m, 61 levels), Masjid Istiqlal `relation/9627236`, Katedral Jakarta `way/97196698`. A height absent from OSM needs a named published source or it does not ship, and Istiqlal and Katedral stay out of `jakarta-landmarks.geojson` per the 10 Oct decision because their published 60 m figures belong to a dome and spires rather than the whole hall footprint. Crucially, while Jakarta has only 7 unnamed `type=building` relations, OSM's Simple 3D Buildings (S3DB) specification maps `building:part` ways **spatially inside** a building outline without requiring a relation: `curate-landmarks.py` now queries the OSM API bounding box of every pinned landmark outline for `building:part` ways with tagged `height`, restoring Wisma 46's 3-step fountain-pen silhouette (33 total features across 4 curated landmarks: Monas 28, Wisma 46 3, Autograph Tower 1, Treasury Tower 1) instead of extruding its 39-storey base outline to the 261.9 m spire height. In `public/app.js`, `jkt-buildings` now yields `mousemove` and `click` inspection to `jkt-landmarks-3d` when both layers are rendered at the cursor point, and `scripts/smoke-atlas-api.mjs` gates `/api/atlas/hydrology`'s 200-only freshness checks behind `r.status === 200` (registering `notRun` on `503` rather than falsely printing `✓`, and failing hard on a broken `200`) while restricting `soft` on `air-quality`, `rainfall`, `synoptic`, and `wind-field` strictly to explicit `HTTP 503` Worker-egress outages. The same correction applies to the hostname rules: `atlas.nonarkara.org` is **BKKx (Bangkok)**, not a Jakarta alias; canonical hosts are city-named.

**Air-lens wind compass** (authored on `cursor/jakarta-wind-direct`, merged as #6) puts a plain sentence on the map: direction from, direction toward, km/h, and the cell count, EN/ID. It averages u/v *vectors*, not bearings — 10° and 350° give north rather than the exact opposite — reads `Near calm` instead of claiming a direction when cells oppose, and takes all its cells from one model hour via `cellsAt(index)`. Added in review: the compass is the only wind number drawn straight onto the map while the lens animates through hours, so it carries the frame's valid time, and the calm branch says "mean of cells" so its magnitude is not read as the same quantity as the directional branch's resultant.

**Pixels, 17 October — the last open verification gap is closed.** The live site was inspected in a real browser (Playwright driving system Chrome headless, no debugging port needed — future agents should do the same rather than wait on `--remote-debugging-port=9656`). Three receipts filed: `docs/WIND-COMPASS-LIVE-2026-10-17.png`, `docs/ISOBAR-DISCLOSURE-LIVE-2026-10-17.png`, `docs/AIR-LENS-PIXEL-VERIFY-2026-10-17.png`. What they prove: the compass renders with its frame time ("Angin dari BL, bertiup ke TG · 2 km/jam · rerata kota dari 8 sel model · 17/10/2026, 10.00.00 WIB"), its arrow DOM transform is `rotate(124)` — exactly the vector-mean toward bearing recomputed by hand from the live `/api/atlas/wind-field` payload (mean from 304° = BL, 1.6 km/h ≈ the stated 2), so arrow, label and data agree; the 1 hPa interval disclosure renders on both the rain and coverage lenses in Bahasa and Indonesia-English (the synoptic panel belongs to those two lenses, not the air lens); and the air-lens frames differ across 2.5 s with zero page errors, which is the animation actually running rather than a static drawing. The wind panel's "8 km" cell spacing is the nearest-neighbour step; the older 18 km median-of-all-pairs figure some reports still quote was that earlier metric, not a discrepancy. Remaining judgement, not verification: whether the rain lens *reads* well with ≈6 isobars against the wind layer — the receipt shows the contours clean over the water, but that is the user's call to make looking at it. GitHub Actions stays budget-blocked, so `actions/checkout@v4→v7` (#2) and `setup-node@v4→v7` (#1) remain held — both tags exist, but a runner upgrade cannot be proven in a pipeline that does not start. **Decision, confirmed: `typescript 5.9.3→7.0.2` (#3) stays rejected** — 7.0.2 typechecks clean but removes the JavaScript compiler API (`transpileModule`, `ModuleKind`, `ScriptTarget` are all `undefined`; the stable entry is a version string and the API survives only under `typescript/unstable/*`), which breaks `scripts/coastal-test-module.mjs`; revisit only when the harness no longer needs that API. `@cloudflare/workers-types` (#4) was merged after a full local gate. The BBQP-never-joins-SIAGA invariant still holds: the two render in separate flood-desk sections, the water-arrival lens states heights cannot be transferred between station datums, and the threshold bands are parsed with the original text retained.


## Design integration · 18 October 2026

Design Read: the city occupies the screen; Research explains one working diagram at a time, with source evidence on a common reading edge. References: Vignelli’s1972 transit diagram for map hierarchy, MoMA collection labels for subordinate reading. Civic map, Editorial methods. Owner-selected CTAN Universa display and SourceSans3 reading remain the two authored families; Palette267 and scientific classifications remain distinct. Line weights distinguish section boundaries, table rows and data strokes.

Adopted the owner's attached anti-slop documents as project/global stack rules, linked through AGENTS, and added `npm run audit:design` to the full release gate. Research shares city fonts/tokens, compact navigation, unboxed metrics, a65ch prose measure, three-column/wrapping process, sequential formula rows, user-controlled wind motion, language-preserving map links and a hidden stage while loading/unavailable. Independent file loading prevents slow archives blocking other counts; a failed catalogue stays unknown. Functional menu/rail labels now SourceSans; Universa stays the identity/display face. Warning text no longer has a nested scrollbar, and the rain introduction no longer repeats its detailed method. Night-light prose now distinguishes750m sensor/500m imagery. Every earned section, canvas, map, geometry and source contract remains.

Independent reviewer inspected1440/1024/390 and found sticky-anchor occlusion, canvas platform fonts and overlapping time labels; fixed all and rechecked. Time labels use collision-free placements/leader lines, without moving the model path or6h markers. Runtime tests drive failed/stalled files and crowded canvas labels. Full36-command suite passed;12/12verification and typecheck passed. Browser play/pause changed true→false; anchor top51.8px clears37pxbar; root390pxpage width390 and23pxmasthead. Detailed findings/receipts: docs/DESIGN-AUDIT-2026-10-18.md. Canonical deploy/live verification follows.


Live design release completed: `jakarta-atlas-20261018-1792334510-014ecdc`, Worker `4c6517af-a7d4-4be2-975e-8ab838df4f3a`, stamped `97f8a7f`. Canonical gate exited0;36tests,12verification,37/37API checks, both-host byte convergence, archives and dashboard envelopes passed. Parent performed live EN/ID, play/pause and responsive checks; independent reviewer checked matching live screenshots/HTML, with interactive independent verification before deploy because its browser binding later disappeared. Final artifact audit caught four mislabeled-width screenshots; re-captured after views from live with separated resize/capture, checked actual pixel widths and saved dimensions.json. Main map and all earned capabilities retained. Global stack rules are durable files under Projects (no parent Git repository); Jakarta's copies/instructions are committed.


## 19 October 2026 · open-session audit

Fixed partial-hour transport distance, current-hour/click-time wind selection, Research refresh/visibility lifecycle and actual FIRMS age contract, clock-based gauge expiry, and crowded phone isobar labels. Preserved all layers and compact Palette267/Bayer design. Controlled-clock tests plus independent visual review passed. See docs/OPEN-SESSION-AUDIT-2026-10-19.md for evidence and boundaries; canonical release completed: `jakarta-atlas-20261018-1792343175-bd1a259`, stamp `c8e9a80`, exact bytes on both hosts, 37/37 API and all remaining live smokes passed. Phone Research play/refresh and production waterways evidence verified; live receipts in the audit directory.


## 19 October 2026 · haze operational evidence

Added bounded NEA Singapore one-hour measured PM2.5 and fixed ASMC situation/dispersion raster references; no numeric issue time or georeferenced raster claims. Haze lens now screens real NOAA-20 detections6/12/24h with linked map filters, equal-age histogram, busiest0.5° bins, sensor/version inspection, JSON export, explicit coverage/attribution gaps and preserved historical ISPU disclosure. Shared five-minute visible-session lifecycle now retires stale/hidden haze fields and rechecks current-hour admission at render/draw. Controlled-clock actual-controller tests, new adapter/analysis tests, independent seven-rule responsive review and local three-source smoke passed. Source ledger60contracts/41integrated. See docs/HAZE-EVIDENCE-2026-10-19.md; canonical release passed: `jakarta-atlas-20261019-1792419539-f086199`, stamp `d7aea80`, all 39 test commands, 12/12 checks, exact bytes on both hosts, 37/37 existing API checks, five NEA regions, both ASMC images and remaining live gates. EN/ID phone/desktop browser, export and source graphics verified; viewport reset and local dev stopped. Verified ASMC octet-stream raster lesson captured in SecondBrain.


## 23 October 2026 · boundary water budget

Added an on-demand, bilingual one-polder rain-volume account in Waterways evidence. Raw DSDA polygon area in EPSG:32748 joins native WorldCover 2021 pixel centres and an admitted current 24-hour rain profile from its actual returned model cell within 20 km. One invalid geometry excluded, original overlap pair retained; no city sum. User assumptions remain distinct from measured operations, available space unknown by default. No calibrated flood depth/routing. Map boundary, chart, hourly table and JSON export are linked. Independent bake review plus seeded conservation tests found/fixed tiny negative full-removal rounding. Visual review found/fixed low-contrast red and orphaned actions; normal compact layout preserved. Reference and receipt: docs/POLDER-BUDGET-AUDIT-2026-10-23.md. Canonical release/live verification pending at this entry; append factual release result after deployment.


Polder water budget live: `jakarta-atlas-20261023-1792743024-598c887`, stamp `c35aa9a`, Worker `3d419fd1-4c7e-4d77-961c-0c5fe998b939`. Canonical release exited 0; full 45-command tests, 13/13 verification, unchanged 208 spatial measurements, both-host byte convergence, 37/37 API checks and 50/50 rendered checks passed. Live browser at 390/1024/1440 verified calculation/export, null vs zero, bilingual state and all theme colours. The first full spatial pass caught an empty side-label strip in the expanded research method; final title/formula plus two desktop prose columns/phone stack removes it without changing baseline reasons. Full production receipt: docs/POLDER-BUDGET-AUDIT-2026-10-23.md. Scientific gaps remain listed there; no calibrated flood forecast claim.


##24 October2026 · scenario admission safety

Fixed sparse-hour admission, unsafe numeric overflow/loss, invalid clock/boundary inputs and nonhour model windows. Shared1e12m³ numerical bound is not a physical capacity; derived totals and conservation residual are checked. Failed context cache clears before Retry. Independent review/regressions passed. Canonical release `jakarta-atlas-20261023-1792779011-daf1308` (stamp b8f6e02, Worker a711e48a-5057-41b8-961f-94dac5455c2e) exited0:13 local checks,45-command chain,208 spatial measurements, both-host bytes,37 API checks,50 live rendered checks and other smokes passed. Production module bytes were directly re-evaluated against malformed and valid cases. No layout/map/font changes.0 production dependency advisories; no claim of an exhaustive security certificate. See docs/SCENARIO-SAFETY-2026-10-24.md.


## 25 October2026 · administrator preparedness references

Added on-demand original-polder→health/school reference join (1,990distinctrecords;767exactduplicateextras merged with aliases), independent of rainfall. Search/paging, map selection with red coordinates and full-map handoff, all-record CSV/JSON brief, source dates/hashes/unknowns retained. No inundation/availability/capacity/shelter inference. Source/controller, optimized-Python admission, independent membership and responsive reviews pass;47command suite,50rendered and5viewport/6lensgeometry checks pass locally. Preserve ef19fda first-screen answer/controlclearance. Canonical release pending; append production receipt. Audit: docs/PREPAREDNESS-CONTEXT-AUDIT-2026-10-25.md; full objective/gaps: docs/ADMIN-READINESS.md.


Preparedness references live: `jakarta-atlas-20261025-1792905097-5c26097`, implementation `5e01926`, final stamp `01cf089`, Worker `1dc3c61d-bce2-4211-be95-fe3faa6d0a25`. Canonical release exited 0: 47-command chain, 13/13 verification, unchanged 208 spatial measurements, both-host exact bytes, 37/37 APIs and 50/50 live rendered checks. Production EN/ID and 390/1024/1440 receipts; Pluit 296-location exports verified despite two-result search, exact red map readout and lens cleanup. Two earlier network-timeout attempts are documented rather than omitted. Full receipt: docs/PREPAREDNESS-CONTEXT-AUDIT-2026-10-25.md. Broader readiness remains active per docs/ADMIN-READINESS.md.

## 25 October 2026 · independent water-source recovery

Audited Claude's report: ef19fda already inherited; wind branch patch-equivalent, no missing feature to merge. Fixed OSM blocking independent water tools and absent scoped Retry; preserve budget DOM/assumptions while recovering. Move initial city camera before async sources so late gauges cannot undo a selection. Independent review reproduced/closed async raster/vector/marker ordering with shared actual-style anchor; scoped compact Retry chip closes inherited frame artifact. Actual-controller regressions, old-code falsification, EN/ID controlled browser recovery, six responsive screenshots/independent seven-rule review, 5viewport×6lens geometry pass; dependency audit0 known production advisories. Production release pending; audit docs/WATER-RECOVERY-AUDIT-2026-10-25.md. No scientific/raw-data claims changed.


Water recovery shipped: `jakarta-atlas-20261025-1792913608-001fbbc`, implementation `001fbbc`, stamp `8cd53d7`, Worker `be33e506-b236-4c8c-a67e-11482481a555`. Canonical release exit0; 48-command chain, typecheck/13 checks, unchanged208 spatial measurements, both-host exact bytes,37 API checks and50 live rendered checks pass. Actual production EN/ID,1440/1024/390/320 captures verify first-screen answer,24px phone masthead, no sideways overflow and retained edited Pluit scenario. Controlled503/retry/late-order tests remain local; source data/model outputs untouched. Independent runtime/seven-rule review closed findings. Temporary own local services stopped. Receipt docs/WATER-RECOVERY-AUDIT-2026-10-25.md.

## 26 October 2026 · settled controls rather than quiet placeholders

Audited af211c1/Claude/MiniMax panel work. Existing compact floor and rail scoping hold; found timing gap in disclosure expansion and innerText stability. Added explicit water/context/rain/preparedness busy lifecycles and shared recursive readiness helper, guarding root/trailing Loading text and equal-length replacements. Canonical rendered audit now sweeps controls across eleven panel lenses at desktop/phone sizes and bites on a delayed nested oversized control. Local117/117; five readiness/eight lens mutants killed; independent runtime/seven-rule review of six responsive screenshots passes. Full eleven-lens geometry and canonical live release pending at entry. Project law1.13/sharedstack1.14. Scientific data, fonts, maps, compact bars, vendor hashes and spatial baseline preserved. Receipt docs/PANEL-READINESS-AUDIT-2026-10-26.md. Shared first-action falsifier gaps remain explicitly separate, with owner WIP source preserved.


Readiness guard refinements before deployment: controlled virtual timer polls reduced without changing the pending/quiet assertions; normal assertion exits now distinguished from signals, timeouts and actual output-buffer failures. Quiet window begins at first terminal sample; six timing mutants and8/11/4 existing regressions pass. Independent code review passed. Reduced source fixtures about6.8MB each, clean copied baselines verified; interrupted identified copy removed. Two canonical attempts stopped before deployment (copy overhead, then child-process timeout); final canonical rerun follows. No new public UI or scientific data changes since the responsive review.


Settled-controls release complete: `jakarta-atlas-20261026-1792989605-923553b`, final guard `923553b`, stamp `79efdef`, Worker `ebfdbd4e-5177-4195-b6ce-66029d7069eb`. Canonical exit0: typecheck,13 checks,53 testcommands,6timing/8lens/11design/4reason mutants, unchanged208 spatial measurements, both-host byte convergence,37 API checks and117/117live rendered checks passed. Earlier local55viewport/lens combinations and independent six-image review passed; final release uses the tightened readiness helper. Actual production EN/ID traffic and nested Pluit references verified, busy states cleared,24px phone header/no sideways overflow. Source, stamps and receipts pushed; own local resources cleaned and viewport reset. Shared two first-action falsifier fixture gaps remain documented, not claimed green. Full receipt docs/PANEL-READINESS-AUDIT-2026-10-26.md.

## 28 October2026 · MiniMax request-state audit

Reviewed uncommitted refusal integration; closed pressure/wind loading precedence, Research/haze stale retries, independent auxiliary feeds, source-point reason copy, dashboard language/air rows and rainfall fast-source race. Added actual-controller429→503 checks, HTTP-date retry parsing, compact four-line refusal budget with old-copy falsification and canonical browser Research/haze recovery. No maps/scientific data/typography/CSS removed or changed. Canonical release pending; docs/REFUSAL-STATE-AUDIT-2026-10-28.md records scope and limits.


Request-state release completed28October2026: `jakarta-atlas-20261028-1793175419-b14e9f1`, stamp `e747909`, Worker `09f04bf1-52b8-4d67-9e0d-2eb1a2c02a67`. Canonical exit0:55command tests,13checks,11refusal mutants, unchanged208spatial cases, both-host bytes,37API checks and142/142live rendered checks. Earlier live139/142 was a non-biting four-line test budget; tightened to three measured normal lines, reran full chain. UI unchanged by that guard refinement. Final EN/ID three-width captures with loaded map/zero page errors and independent review pass; one aligned watch reason replaces four repeats, saving50px phone/97px desktop at unchanged type size. Concurrent MSH/geometry captures preserved with provenance. Shared first-action falsifier gaps remain separate/not green. Full receipt docs/REFUSAL-STATE-AUDIT-2026-10-28.md.

## 29 October 2026 · Blind-spot repair, the source status, and what the receipt could not see

The thin top bar that shipped on 28 October stood in front of the masthead as a plain `<div>`. The spatial instrument counts a band that is fixed, sticky, or an in-flow `<header>` outside `<main>`; a `<div>` is none of those, and by standing in front of the masthead it pushed the masthead off `top:0`, so the masthead stopped being a band too. The instrument's reading fell from 23px of top chrome to 0px, the receipt was re-baselined to 0px, and the gate went green on a page that has chrome. Zero is smaller than 23, and a smaller number reads as an improvement.

The bar also carried a second clock (the footer had one), an inline script (so its hard-coded Indonesian could not be translated on a bilingual page, and could not be tested), an `aria-live` region around a clock that ticked every second (a screen reader asked to announce the time once a second), and a "N umpan langsung" count that measured DOM elements with text — a feed showing an error message counted as live. All of it was visible in the pixels; none of it was in the receipt.

Two repairs, both permanent rather than cosmetic:

1. **The chrome census** (`scripts/chrome-census.mjs`, `npm run audit:chrome`). The receipt and the page now answer for each other: the receipt says what the chrome is, the census measures independently what is painted above the content, and if they disagree the receipt is wrong. Content inside `<main>` is content — the census counts what the instrument counts, plus what it cannot see. It runs in the release before the stamp, and it carries a falsifier (`npm run audit:chrome:falsify`) that plants the exact band shape that shipped and requires the census to catch it. A gate that has never failed protects nothing. Full receipt `docs/CHROME-CENSUS.md`.

2. **The source status** — the honest replacement for the bar, and the gap the daily-monitoring pilot names: one line per source the page reads at runtime, with the publisher, the tier the publisher stamped, the stamped time, its age, and whether it is inside the freshness rule the product already applies to that kind of source. The rules live once, in `SOURCE_RULES`, and the panels read the same numbers — a status view that disagreed with the panel it describes would be a second opinion, and a second opinion is not evidence. A refused source is a refusal (never a zero, never a silence, never a stale reading); a source that did not answer is named as such. It is bilingual, it announces through a status region rather than on a timer, and it adds no band: it lives inside `<main>`, where the instrument can see the masthead again.

The strip changed the phone's arithmetic, and that had to be paid for honestly: the map is sized to leave room for what stands above it, so the footer and the last of the map still stand on one screen.

One correction worth recording, because it nearly became a wrong fix. The phone renders the observations and warnings panels at zero height, and the first reading of that was "the content is unreachable". It is not: `dockPanels()` moves the readings into the Cuaca dialog and the warnings into the warnings dialog below the console width, by design, and the panels are there — closed. A CSS change made on that false premise collapsed the phone map from 785px to 170px; it is reverted, the map stands at 756px, and the phone shows the source status, the map, and the footer on one screen.

## 4 November 2026 · Agent reconciliation and first-screen truth

PR9 merged; PR8 superseded by exact Wrangler4.157.0 (a4c1bcf), full dependency audit0, TypeScript5.9.3 preserved. The reported masthead merge had already been reverted. Reimplemented the compact reachable Data trigger with full ledger/Refresh, viewport clamp, pending semantics and immediate return-from-hidden refresh. Removed duplicate version/Menu overlap. Added actual loaded-map, control overlap, enlarged-type and open-ledger tests to the canonical rendered gate, with original-defect falsifiers. Normal phone masthead27px replaces23+33px bands; desktop38px unchanged. New geographic law: legacy class-default/missing/invalid heights remain flat footprints, including unknown landmarks; inspector/filters/confidence/future baking agree. No source geometry or raw archive counts discarded. See docs/reconciliation-2026-11-04/AUDIT.md; canonical release pending.

4November release continuation: first UI/height release reached exact edge bytes but API gate stopped35/37 on NASA/Himawari unavailable.47cee7f adds factual availability reasons and shared hard imagery-envelope validation; availability remains separately degraded. An inconsistent embedded1001 spatial sample was not reproduced by focused original-instrument/independent real-map captures; unchanged full208 sweep subsequently passed. Later census operator-stopped after23min; active await unproven, but independent actual-function fixture proved unbounded font/evaluation readiness. Added30s fail-closed measurement deadline, route/width/stage progress and cleanup/denominator tests; exact24px real-browser falsifier3/3 still passes. Final canonical release pending; no baseline exemptions added. See reconciliation receipt for stopped attempts and limits.

4November census follow-through:30s deadline exposed an unreadable first339px parsed-document wait (0/208, beforedeploy). Timer-based100ms DOM polling now avoids depending on animation frames. Deterministic real-browser delayed-document/disabled-RAF fixture measures newreader, rejects restored oldpolling; independently3/3 stable afterfirst-read latchfix. Full/falsifier Chromium flags were different; now one shared platform-default config, actuallaunch unitcontracts enforceit. Fullpilot208/208 and realplantedband3/3 pass. Guard addedcanonical rendered audit; no productCSS/baselinechanges. Previous activewaitcause remainsunproven; final canonical releasepending.

4November e80b3fe deployment: both-host exactbytes eventuallypass aftertransienttimeouts, independentlivegeography/unknownretentionPASS. API37/38 stoppedonourvalidatorPNG-only mistake; actualtruecolourisJPEG. FixeddeclaredPNG/JPEGextension binding, addedactualWorkerfull10healthyfixture+JPEGassertion+SVG rejection. Directlive+independentcatalogue10/10availablevalid, radartrue; priorGIBSoutage recovered. Fullcanonicalrerunpending; no productdata/layoutchangedbyvalidatorfix. Allfailedattemptsretainedinreconciliationreceipt.


## 4 November 2026 · Verified release closeout

Live `jakarta-atlas-20261104-1793808764-29566bc`, Worker0f7e1988-ed38-48f1-ab16-0cd1ac0e4e6a, source29566bc/stampe90f2fb. Canonicalreleaseexit0:13verify,59testcommands,spatial208,census208,API38/38,rendered145/145,0browserpageerrors, both-host3consecutivebyteprobes. Independentexact-tagheight/unknown-footprintretentionPASS; livecatalogue10/10available+radartrue. Rootnormal/open/enlarged3widthreal-mapchecksPASS. FinalMSH12viewsregeneratedportablelinks+paintedvisibilityafterartifact-onlyexporterfix, targetedactual-readerolddefectfalsifierPASS andindependentreviewapproved; no runtime/assets/deps/configchangedafterrelease. Fullreceipt docs/reconciliation-2026-11-04/AUDIT.md retainsallstoppedattemptsandmeasurementlimits. No claimofexhaustivepublicdata, calibratedflood/hazeforecasts oruniversalspatialinstrumentperfection.

## 5 November 2026 · GLM masthead regression repair

Clean pushed f0c6ebc changedonly3files after95c3613 but liveboot failsundefineddedupeMasthead, then$; controls/source/readiness removed, malformedNAV/SUMMARY/DETAILS, header56/74px despiteoneheaderelement. Restoreearnedcontrols/nativeMenu/sourceledger andremoveunsupportedruntimeDOMdeletion/versionunderlogo. Keepdensityintent byvisuallyhidingretainedsemanticmapheading/status(role=status), iframeexplicitlysinglegridrow. Preview27/38pxheader; mapstartsaty27/38; phoneiframe815px,source-opennogain/loss,3Dcameraactual60. NewDOMclosure+Menu/mapmode+18pxentryfalsifiers pass; full59commands/typeverify13pass,scanner0points/5priorallowances/19qualificationreviews. Independent9screens+ID/ENkeyboardPASS0errors. Receipt docs/masthead-repair-2026-11-05/AUDIT.md; canonicalreleasepending. No data/font/palette/geographicmodelchanges; no baselineupdate.


5November verifiedcloseout: `jakarta-atlas-20261105-1793856771-f1c28cb` live, Worker42e532ec-63fd-4796-9b16-96a7d6b831d9,stampf5ff573. Canonicalexit0 type/verify13/59commands/spatial208/census208/API38of38/rendered145of145,0errors,bothhost3byteprobes; baselineunchanged. Independentnormal-liveID/EN390+ID1440PASSoneheader27/38,mapYsame,Menu/weather/source5rows/Controlsallwork. Fullnormal/source-open/enlarged3widths actual3Dcamera60PASS; phoneiframe815px. MSH12viewsrecordcurrent. Own8895stopped, retiredrepo/sharedservicespreserved. Fullreceipt docs/masthead-repair-2026-11-05/AUDIT.md. Oneheadercountaloneisnotstartuporfunctional/spatialproof; canonicalmustnotbebypassed.

## 5 November 2026 · The walkthrough layer, and the axis the receipt could not hold

A location scout (Rokehan, by MIYADAIKU) was pointed at: a browser tool that renders any real place
as a 3D line-art plate from OpenStreetMap geometry and elevation, in seven seconds, with a "stand
here" camera at eye level and a "make this the near area" rebuild. The tool itself is out — its terms
forbid copying, reposting and redistributing the programme, its screens, its text and its data, and
embedding a third-party tool on a Jakarta public site is not a trade an agent can make on the owner's
behalf. But what it is *built from* is open, and one of those ingredients we did not have: elevation.
Everything else it does, our atlas already does at a larger scale.

So the walkthrough layer is the descent it demonstrates, built on our own data and our own gates: the
place context gains **"Berdiri di sini"** (the camera stands on the spot), the 25 AWLR stations join
the references it already loads (so the walkthrough's gauge is one click away, with its publisher, its
SIAGA bands and its dates — and, said plainly in both languages, *no live reading*), and the ground
under the place is read from Terrain Tiles through our own edge, because the bucket sends no CORS
header and the public site still talks only to itself. It is reported with its source and its
resolution, and it is never subtracted from a gauge level: a gauge reads against its own datum, and
the project's own words are that heights cannot be transferred between station datums.

Looking at a location scout also found a defect that no gate could see, on the live site, that day.
The seven-zone world clock took 610px of the masthead and pushed the last two navigation links out of
the bar — one cut mid-word ("At") — at every width from 1001px to 1599px. The spatial gate passed.
The chrome census passed. The MSH evidence said "no sideways scroll, nothing past the edge". All three
were right, and all three were blind: they measured how *tall* a chrome band is and never asked
whether the band's *content fits inside it*. The clock now yields to the navigation below 1600px,
the navigation takes a row of its own below 1100px, and the census grew that axis — which caught the
defect on its first run, in exactly the widths where the navigation was being cut.

## 30 November 2026 · What the audit could not see, and what it measured anyway

The release gate is green on `main`, and running the canonical list from a clean
`npm ci` confirms it: the secret scan, typecheck, the contract checks, the whole
test suite, the spatial gate and its falsifier, the chrome census and its
falsifier. The census is in CI now, and Playwright is this repository's own
devDependency, so the browser gates no longer depend on a sibling checkout.

One thing was worth checking rather than accepting. The spatial gate's verdict
had been flipping on the same commit — it failed once and passed once, the
atlas's page-tools row growing 33px, a whole wrapped line. The cause was not a
flaky instrument: the display faces are served with `font-display: swap`, so
they arrive after first paint, change the header's text metrics, and the header
wraps. A consumer that trusted "ready" and measured the page saw one page in
the measuring window and a different page in the next. The atlas's ready
handshake now waits for the faces, so the layout that is announced is the
layout that stays, and the gate stopped flipping.

The lesson is about probes rather than pages. `text-size-adjust` applies in a
mobile context only: a desktop probe that sets it to 200% sees the computed
style say 200% and every measurement stay identical. I nearly called the
atlas's 200%-text audit vacuous on that evidence; re-run with a mobile
context, the font went 12px → 24px and the layout reflowed, and the audit was
right while my probe was invalid. Before trusting that a harness tested
something, check what the probe actually changed: the computed style is what
you set, and a measured quantity is what the reader gets. Only the second is
evidence.

What remains visible rather than fixed: at 200% text the open Evidence panel
covers the "Around here" watch control. It is measured now (the panel opens at
the map's top + 4px; the watch floats on that map, so the panel necessarily
covers it), and no gate checks it. The fix is a design question — which panel
wins — and it moves the Evidence panel at every width, so it is the owner's
call rather than a quiet CSS edit here.

## The commits that described work they did not contain · 7 December 2026

Eleven commits had been sitting on local `main`, unpushed, while the live site
served build `6ca8479` — a commit that existed on no remote. `origin/main` last
carried a build stamp for `ad655f0` from 29 November. The deployed bytes were
reproducible from this machine alone. Pushed; the live build, its three
predecessor builds and the MSH evidence that names it are all on `origin/main`
now. A release whose commit is not on the remote is not a release, it is a
local experiment that happens to be public.

Reading those commits rather than trusting them was the whole job. Two of them
describe work that is not in their diffs. `c882a6f` says "extract handlers to
modules" and "eliminate duplicate code between index.ts and areas.ts"; it
created `src/areas.ts`, `src/constants.ts` and `src/shared-weather.ts` — 309
lines — and **nothing imports them**. `index.ts` still defines the four areas
handlers at 272–357 and routes to its own copies at 1280–1283. The extraction
was never wired, so the commit did not remove duplication, it added a second
copy of it. `2d4bce2` says it removed a CSS top-push; no CSS file changed
anywhere in the eleven commits. Both were removed with `git rm` — the copies
were byte-identical to the live handlers minus their comments, so nothing was
lost, and a real extraction of a 78 KB `index.ts` is still worth doing as its
own reviewed step.

The third claim was in a test rather than a commit message.
`atlas-text-reflow-audit.mjs` called `window.renderEnvironmentEvidence` twice
to populate the "Around here" card, under a comment saying this "prevents the
overlap check below passing vacuously against a hidden card".
`renderEnvironmentEvidence` is a plain declaration in `app.js`; it is never
assigned to `window`. Both calls were `if (render) render(...)`, so both did
nothing, silently, while the comment claimed a guarantee. The card's own
assertion — `aroundHere.width > 0` — is the real vacuity guard and it was
already there, so removing the dead calls loses no protection. Whether that
assertion currently holds is **unverified**: the rendered audit has not been
run since. If the card is not visible in that state, the audit will fail, and
that is the honest outcome rather than something to paper over.

One plan of mine was wrong and the code said so. I intended to consolidate the
single-flight cache, which exists five times, into one implementation. It
cannot be done: `coastal.ts` and `hydrology.ts` are transpiled **alone** into
`data:` URLs by their test harnesses, where a relative import is unresolvable,
and `haze.js` and `jakarta.js` are imported directly by Node, where
`./cache-single-flight.js` does not exist on disk. The duplication is
load-bearing. Load-bearing duplication is only safe if it cannot drift, so
`scripts/test-single-flight.mjs` now holds all five to one behavioural contract
— concurrent callers share one fetch, a settled key is released, a rejected
fetch is released so a failure never becomes a cached answer, distinct keys
stay independent — and kills fourteen mutants of the five sources to prove the
contract bites.

That contract also found a real defect. `createSingleFlightCache()` built every
cache on one module-level map, so two caches keyed alike deduped each other's
work and one cache's `clear()` dropped the other's in-flight promises — while
the interface promised an instance. The map now lives inside the factory, and
the hoisted-map version is the falsifier that must fail the isolation check.
The battery could not see that mutant; it drives one cache. It took a second
falsifier, which is the point: a check that cannot see a defect is not evidence
about it.

Two mutants of my own were wrong before the test was. `samePromise` asserted
that two concurrent callers receive the identical promise object, which an
`async` function can never do — one upstream call is the real claim. And a
mutant regex matched `if (existing) return existing;` on one line, which
TypeScript reformats onto two, so the mutant changed nothing; the
changed-nothing assertion caught it. A mutant that matches nothing proves
nothing.

## The frame, the local stack, and the check that had never run · 7 December 2026

Three things were true at once and none of them was visible from the source.

**The dashboard's map had never been measured.** MP-01 on `/` was reported
UNVERIFIED at every width, because the map is `iframe#city-map` and
`elementsFromPoint` does not enter a frame. The checker now asks the parent
which points show the frame and the child what the frame shows at each of them.
The fixture proves the two numbers differ: a frame covering the whole parent
whose map covers a quarter of the child reports `frameSharePct 100`,
`visibleSharePct 25`, and raises MP-01 — a checker measuring the frame's rect
would report 100 and pass. Doing it also exposed a second blind spot: `decidedAt`
did not treat an IFRAME as a replaced element, so every point over the map fell
through to the page behind it and the map panel read as dead space. With both
fixed the measurement is real, and it found something: **on `/` at 1440 the map
is 58% of the first screen** — the frame is 62% and the atlas's own chrome inside
it costs four points. It passes at 320–1024 (78–91%). That was a budget miss and a
design decision, not a defect, and the owner ruled on it on 7 December 2026:
**keep 58%, and record it.**

**`npm run dev` did not work at all.** `wrangler dev` aborted with
`Incorrect type for map entry 'ATLAS_VERSION': the provided value is not of type
'function or ExportedHandler'`. workerd treats every named export of an entry
module as a possible entrypoint and validates it at startup; `src/index.ts`
exported thirty values, and no contract test imported one — they all take
`.default`. The deployed runtime tolerates it, so production was never affected
and nothing noticed, because no gate runs `wrangler dev`. A minimal reproduction
confirmed the rule before I touched anything. The exports are now module-private,
with the reason in a comment at the top of the file so nobody re-adds one.

That fix is what made the second thing possible. **The 146-check rendered audit
now runs against a local stack**: `wrangler dev` plus `ARCHIVE_BASE` pointing the
PMTiles requests at the deployed archive — an escape hatch `auditDashboardChrome`
already had and nobody had ever passed. It passes 146/146 locally and 146/146
live. It is deliberately not a step in `gate-local.sh`: it needs live
third-party APIs and the production tile archive, so a provider outage would fail
a push for a reason unrelated to the change. It is a pre-push step and a nightly
monitor.

**And the check that had never run.** `auditAtlasTextReflow` asserted that the
open evidence panel does not overlap the Around Here card, and the card only
exists once an environmental layer is chosen. An earlier version tried to
populate it by calling `window.renderEnvironmentEvidence`, which app.js never
exposed — a plain declaration — so both calls did nothing, the card never
appeared, and the assertion passed while measuring nothing. When those dead calls
were removed last week, the audit began failing honestly, which meant **the next
release would have failed**. The card is now reached through the page's own
change handler, the state a reader reaches by choosing a layer. A direct
`selectOption` was tried first and refused: the select lives in a collapsed
drawer, and both real reader paths — the lens strip and the drawer — perturb the
geometry the audit measures. The falsifiers still bite, so the check is now
measuring something real.

The geometry audit had an npm script and no caller anywhere. It cannot join the
pre-merge gate — 55 page loads of a 3D atlas, every panel waiting on a live
upstream — so it and the rendered audit now run on a schedule against the
deployed site. That closes a gap nothing else covered: the deployed site can
break with no code change at all, and the release chain only looked again when
somebody happened to release.

Wrangler's three high-severity advisories were `ws` under `miniflare`, reachable
only through `wrangler dev`; `npm audit --omit=dev` was already clean. The fix is
`wrangler@4.171.0` — two patch releases, not the `--force` major the tool
suggests — and `npm audit` is now zero.

On the product, the slop check went from 112 findings to 36 with S0 still 0:
FM-01's 56 sub-16px fields are gone behind a phone-width floor declared as a
floor, SP-12's 11 text spills are gone behind two line-height values that were
below the font's own content area, and the brand link no longer sits at 21px
inside a 27px band. An attempt to extend its tap area with a `::after` measured
as no change and the reason is worth keeping: the map panel is positioned and
comes later in the document, so it paints over the masthead's overflow and the
pseudo-element never won a hit test. A 44px target there would have to steal the
top of the map. The link now fills its row instead, which is what the band
honestly has. The `/research` void is allowlisted by EVIDENCE — the band that
carries `div#figures` — not by route, so a hole on that page that is not the
figure grid still reports; `scripts/slop-suppress.mjs` exists so that rule can be
falsified without a browser.

**December 7 decision, superseded on December 10.** The map share at 1440 was accepted for this build. The later map-first decision restored the 60% visible-map floor and removed the exception. The owner's
ruling was to keep it, so it is recorded the way every other deliberate choice in
this repo is recorded: a line in `STYLE.md` that says what the composition is and
why, and an allowlist row that quotes that line verbatim. What makes this one
different from the rows beside it is the width. A row saying "MP-01 on `/`" would
have swallowed the phone measurements too, and those are not a decision — the map
is 78% at 320, 90% at 390, 91% at 768 and 88% at 1024, all passing. So
`suppress()` takes a viewport and the row carries `viewport: 1440`, and the
falsifier proves the narrowing bites in both directions: the 1440 finding is
suppressed, the same finding at 390 and 1024 still reports, and so does the same
finding on `/atlas`. The measurement itself is unchanged — the finding is still
raised, still sampled across both documents, and still listed in the packet with
the line that excused it. What changed is that the number now has an owner and an
expiry (`2027-06-01`), instead of being re-raised on every run and re-argued.
Findings 31 → 30, S0 still 0, unverified still 0.

## The slop lock · 9 December 2026 (claude-opus-5.5, plan docs/PLAN-2026-12-09.md Phase L)

- SP-03 compared text inside closed `<dialog>`s with the visible panels; all 30 standing findings on `/` were that noise. The checker now counts only rendered sections. Findings 30 → 0; fixture `hidden-dupe` and a mutation prove it.
- Three layers now stop design slop. Commit: tracked `.githooks/pre-commit` (run `bash scripts/install-hooks.sh` once per clone). Gate: step 10 `slop-ratchet.mjs` fails any open S1 (a finding chosen in STYLE.md Allow passes); step 11 is its falsifier. Release: `check-review-receipt.mjs` refuses UI whose fingerprint has no PASS receipt from an agent other than the builder.
- Whole-`public/` static law in `test-anti-slop-design.mjs` with ratchet ceilings (literal font-size 12, z-index 22, `!important` 28, loose hex 11); they only go down. 19/19 mutants killed.
- Repository `CLAUDE.md` now loads `AGENTS.md` and `STYLE.md`. Release commits warn when `RELEASE_AGENT` is unset.
