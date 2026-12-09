# Jakarta dashboard agent instructions

Read `README.md`, the latest entries in `context.md`, and `docs/ANTI-SLOP-DESIGN.md` before changes. Deploy this repository, not the archived sibling Jakarta atlas repository.

Apply the installed `anti-slop-design` skill before UI work. `npm run audit:design` is a mandatory part of `npm test`, CI and the canonical release. It checks objective contracts; it does not replace the required responsive screenshots and independent visual review. Preserve CTAN Universa for display and Source Sans 3 for reading, Palette 267, semantic map colours, all maps/canvases/charts and earned source data. Never reduce a file by more than 30% without owner approval. Keep credentials in the environment.

Use commit pathspecs and an `Agent: <name>` trailer. Done means commit, push, canonical `npm run release`, exact deployed bytes and live browser verification. Do not deploy uncommitted assets or use the old atlas checkout to deploy this Worker.

<!-- slop-field-guide:v3 -->
## Design slop & layout hallucination (Non's law)

Edition: Dr Non Arkara's edition · canonical Nonarkara/Non-Slop.
Full guide: `docs/design/SLOP-FIELD-GUIDE.md`. **This repository's adoption record: `docs/design/SLOP-ADOPTION.md` — read it, it says what does not apply here.** Read both before any UI work or review.
Precedence: human task & contrast > `STYLE.md` > `docs/MSH-LAW.md` / `docs/ANTI-SLOP-DESIGN.md` / `AGENTS.md` > the guide > framework defaults.
Slop = a default nobody chose. Style = a choice somebody made. Never strip Non's voice, humour, colour or signature.
Three "spatial hallucinations": layout MSH (unjustified space), geometry faults (overflow/occlusion), map MSH (invented lat/lng). Never mix them.
1. Render it. Geometry is never judged from source. Capture 390, 1024, 1440 (and 320).
2. A finding = pattern ID + selector + measurement (or file:line, or screenshot region). "Looks generic" is not a finding.
3. Compact first: the task fits the first screen; scroll only for interesting detail; symbols over prose; boxes fit content (≤2× width, ≤1.6× height).
4. Map/data: the map keeps the viewport, top and bottom bars ≤56px each, nothing covers the map on load.
5. Logos sit directly on the page surface: no box, border, chip, pill, shadow or backing panel, ever.
6. The eight giveaways (NG-01…08) are banned unless `STYLE.md` names them. Fonts: exactly Universa Civic + Source Sans 3.
7. Subtract before add: one radius system, ≤3 shadows, no emoji icons, no decorative gradient or glass, no first-load modal. Box, pill and type-size budgets are declared per route in `STYLE.md`; a budget breach is a prompt to investigate. S0 fails always; a new S1 finding fails the gate until it is fixed or named in `STYLE.md` Allow.
8. **This product ships Indonesian and English only — there is no Thai and no CJK.** Do not import the guide's TH-\*/ZH-\* rules; they describe a surface that does not exist. `lang` per block and the Indonesian length budget still apply.
9. Measurements run inside `scripts/gate-local.sh`, the one definition of green. A second script may not define pass.
10. Builder ≠ auditor. A different agent reports PASS/REVISE/BLOCK with auditor, URL, widths, langs, findings, kept-on-purpose and unverified.
11. Never invent data or proof, rename the product, reorder sections, or "fix" by deleting earned content.
12. No scores, quotas or AI-likeness percentages. Evidence plus an independent reviewer decide. S0 fails always; a new S1 fails until it is fixed or named in `STYLE.md`.
13. Jakarta's own families, which the guide does not have: **DQ** data honesty (a refusal is not a zero; unknown is not 0; never join two datums), **EV** evidence integrity (evidence names the build and the surface it reached), **GG** gate integrity (one definition of green; every gate has a falsifier shown to fail), **IF** embedded surfaces (a parent gate may not claim a pass for a child it cannot see), **RL** release continuity (the deployed build's commit exists on the remote; a commit message's claims are checkable against its diff).
14. **The lock, three layers.** At commit: `.githooks/pre-commit` (install once: `bash scripts/install-hooks.sh`) refuses secrets and any radius, gradient, drop shadow, rejected font, emoji or ceiling breach in `public/`. At the gate: `scripts/slop-ratchet.mjs` fails any open S1. At release: `scripts/check-review-receipt.mjs` refuses UI no second agent reviewed (`design/review-receipt.json`).
15. Open sessions in `Jakarta-dashboard`. The sibling `Jakarta/` folder is the retired atlas; never edit or deploy it.
<!-- /slop-field-guide:v3 -->
