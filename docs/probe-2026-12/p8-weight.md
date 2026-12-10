# P8 · Weight on a phone (2026-12-09)

Local build jakarta-atlas-20261207-1796646266-e58c2ff, 390×844, Chrome, throttled to 150 ms latency / ~6.4 Mbit/s down (Fast-4G-like). Script: scratchpad p8.mjs. The local dev server may not compress like the edge, so transferred bytes are an upper bound.

| Route | load event | requests | transferred | GeoJSON fetched on first open |
|---|---|---|---|---|
| `/` | 1.76 s | 83 | 1.53 MB | health, landmarks, rail |
| `/atlas` | 1.44 s | 62 | 1.43 MB | landmarks, rail |

- `risk.geojson` (4.7 MB), `green.geojson` (4.0 MB), `traffic-cameras.geojson` (2.1 MB): **not** fetched until their lens opens. Plan item confirmed.
- `jakarta-rail.geojson` (0.5 MB) loads at first open because the default "Kota 3D" view draws the rail lines. Needed, not a defect.
- `health.geojson` loads on `/` only. Not yet traced which first-screen element draws it; candidate for a follow-up if nothing visible uses it.

No fix proposed: nothing large loads before it is needed.
