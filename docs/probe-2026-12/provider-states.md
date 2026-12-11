# Provider-state checks

## What the release instruments exercise

| Reader journey | Controlled verification |
| --- | --- |
| Dashboard Warnings and Flood desk | Loading, full, empty, partial, refusal with retry window, outage, transport failure, malformed response, stale bulletin, recovery and expiry. The real atlas iframe acknowledges added and removed warning selections. Downloaded JSON retains the matching state. |
| Radar, clouds, observed water, recurring water and night lights | All five lenses switch under delayed initial loading, valid empty results, partial imagery, malformed metadata, refusal, network failure and recovery. Provider and date follow the selected layer. The fixture tests metadata with simulated tile responses. |
| Dashboard dialogs | All nine dialogs open and close by keyboard in both languages at five widths across three themes. Civic reference retries after an outage and distinguishes empty data. A delayed Transit response leaves the active Civic dialog and map alone. |
| City watch, haze and Research | The refusal-session audit exercises shared refusals, independent sources and recovery. |
| Atlas layout | The geometry instrument sweeps all 16 lens deep links in both languages. A missing or veiled canvas marks the measurement unverified. |

A separate controlled spot check exercised HTTP 429 and 503 against the eleven other atlas lens entries at 390 px Indonesian and 1440 px English. All 44 panels settled with no page errors. The configured tests distinguish equivalent states at their shared caller. A full cell-by-cell scripted matrix across the remaining forecast, observation, static inventory and controller paths remains open.

## Narrow Air lens

In the Indonesian 320 px case the previous wind note overlapped Quick jump by 40 × 13 px. The revised offsets clear the wrapped controls, and the rendered check reinstates the previous offsets to verify the overlap is detected. At 341–344 px the evidence panel now leaves room for the wrapped compass.

At 200% mobile text the expanded Air evidence, compass and Quick jump can still overlap at very narrow widths. The general enlarged-text audit covers separate atlas and dashboard journeys.

## First map frame and startup transfer

Three cold Chromium runs per build at 390 × 844 used 150 ms latency and 800,000 bytes/s download. Both local route servers used real PMTiles ranges from the public host, simulated provider outages and the same viewport. The first frame measurement required a visible atlas canvas and hidden loading veil.

| Median | Before | After |
| --- | ---: | ---: |
| Time to visible map | 4.354 s | 4.348 s |
| Requests | 85 | 81 |
| Total transferred bytes | 3,382,428 | 3,565,653 |
| Requests for four closed reference surfaces | 4 | 0 |
| Transferred bytes for those four requests | 212,426 | 0 |

The four deferred assets are health geometry, the transit index, civic metadata and ISPU. Overall transfer varied with map requests, and these runs show no measurable first-frame speedup.
