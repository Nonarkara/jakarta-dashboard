# Release runbook

`docs/RELEASE-2026-10-11.md` recorded one release. This is the procedure.
Written 7 December 2026, after eleven commits — three releases' worth — were
found sitting on local `main` while the live site served a build that existed on
no remote.

## What a release is

`npm run release` → `bash scripts/deploy-live.sh`. It verifies locally, stamps,
deploys, then verifies **the exact deployed bytes**. It deploys only committed
work: an uncommitted tree means the bytes on the edge cannot be traced to a
commit, so the script refuses to start.

Never deploy by hand. `wrangler.toml` sets `[build] command =
node scripts/require-release-gate.mjs`, which refuses a bare `wrangler deploy`
unless `RELEASE_GATE=1` — and only this script sets it.

## Before you start

- The tree is clean. Untracked files under `public/` and `src/` count as
  uncommitted, because `wrangler deploy` ships them too.
- Node matches `.nvmrc`.
- Chrome is installed, or `CHROME_PATH` points at one. Several gates drive it.
- No other agent is deploying. The script takes a `mkdir` lock in the git common
  dir; a second deploy is refused rather than interleaved.
- `RELEASE_AGENT=<your-name>` is set, so the stamp and evidence commits name you.
- **Review receipt.** `design/review-receipt.json` matches the current UI. The
  release refuses otherwise (`scripts/check-review-receipt.mjs`, right after the
  gate). If you changed a first-party page, stylesheet or browser module under `public/`, a *different*
  agent audits the candidate (docs/PLAN-2026-12-09.md §7), then writes the
  receipt with `uiFingerprint` from `node scripts/check-review-receipt.mjs
  --fingerprint`, `verdict: "PASS"`, and its own name as `auditor`, and commits
  it with its own `Agent:` trailer. The builder never writes the receipt.

## What happens, in order

1. **The gate.** `bash scripts/gate-local.sh` — the same script CI runs, so a
   gate cannot live in one and not the other. Twelve steps: secret scan, `npm ci`,
   typecheck, `verify`, the whole test suite, the spatial gate **and its
   falsifier**, the chrome census **and its falsifier**, the slop checker,
   the S1 ratchet **and its falsifier**, and the slop checker's fixture
   falsifier. The ratchet rejects any open S1 finding after the allowlist is
   applied.
2. **Review and cleanliness.** The script checks the independent review
   receipt against the current UI fingerprint, then checks the working tree
   again before stamping.
3. **Stamp.** `npm run stamp` rewrites the asset cache-busters and the build tag.
4. **Snapshot.** `release-snapshot.mjs write` freezes the inputs.
5. **Deploy.** `RELEASE_GATE=1 npx wrangler deploy`.
6. **Stamp commit.** Built from verified blobs in a separate index and applied
   with `update-ref`, so a parallel working-tree change cannot alter it and
   unrelated staged work stays outside it. It happens **before** verification,
   so the commit recording what reached the edge exists even if a later check
   fails. The stamp is a fact about the deploy, not a verdict on it.
7. **Deployed bytes.** `verify-deployed-bytes.mjs` requires matching bytes on
   the canonical hostname and then the custom domain.
8. **Smokes.** `smoke`, `smoke-official-networks`, `smoke-water-context`,
   `smoke:api`, `smoke-haze`, `smoke:dashboard`.
9. **The rendered audit.** Browser checks against the live page. It is the only gate
   that can see a control which renders correctly and swallows its own clicks.
   An explicit browser-process or connection loss allows one retry. Product
   assertion failures stop the release immediately.
10. **MSH evidence.** `msh-evidence.mjs` measures the **deployed** build into a
    scratch directory and moves it into `docs/msh` only on success, then commits
    it. A record naming an older build is a receipt for a page that is not
    there, so a failed capture fails the release loudly and prints both builds.

The elapsed time depends on browser startup, the viewport sweep and upstream response times.

## When it fails

**Before the deploy.** Nothing reached the edge. Fix the failure and run it
again. The `on_exit` trap discards this attempt's stamp if all frozen inputs
still match, so the tree is left clean.

**After the deploy.** The bytes are live and the script says so explicitly:

> release FAILED after the bytes went live at `<build>`.
> The stamp commit records what reached the edge; it is not a verdict.

The stamp commit and the MSH record may or may not exist depending on how far it
got. **Do not redeploy by hand and do not `wrangler deploy` to "fix" it.** Read
which check failed and fix it. If the shipped product assets are correct, use
the existing stamp to rerun exact deployed-byte checks, smokes, rendered audit
and evidence capture with the release lock held.

```bash
RELEASE_AGENT=<name> npm run release -- --verify-live <build-tag>
```

Recovery requires the checked-out build tag and a matching stamp commit. The
deployed bytes must match on both hosts before recovery can publish evidence.

**The lock is stuck.** A SIGKILL leaves `jakarta-deploy.lock` behind. If no
deploy is actually running: `rmdir` it. The script prints the path.

## After a green release — the step that was missing

The release commits the stamp and the MSH evidence **locally**. It does not
push. That is how eleven commits, three builds and three evidence records ended
up on this machine alone while the public site served them.

```bash
git push origin main
git branch -r --contains "$(git rev-parse HEAD)"   # must name origin/main
curl -s https://jakarta.nonarkara.org/ | grep -o 'v=jakarta-atlas-[a-z0-9-]*' | head -1
grep -m1 -o 'jakarta-atlas-[0-9a-z-]*' docs/msh/MSH-EVIDENCE.md
```

Three things must agree: the live build tag, the build named in the MSH record,
and a commit that exists on the remote. This is RL-01 and RL-02 in
`docs/design/SLOP-ADOPTION.md` §5, and it is the whole reason this runbook
exists.

## How to read the verification results

- The suite totals count commands run by [the test runner](../scripts/run-tests.mjs).
  A command can cover several contracts or mutations. The local gate, release
  smokes, release browser audit and scheduled monitor each have their own results.
- The existing `GET /api/atlas/areas` route is exercised through the Worker.
  The release contract checks malformed bounding boxes and HTTP 405 for POST.
  The live API smoke checks HTTP 200 and all 12 curated places within the
  Jakarta bounding box. [Worker contract](../scripts/test-release-contract.mjs) · [Live API smoke](../scripts/smoke-atlas-api.mjs)
- The canonical release runs the rendered audit against the stamped build.
  For pre-push browser verification of UI changes, run it against `npm run dev`
  with `ATLAS_URL` set to the local Worker and `ARCHIVE_BASE` to the production
  tile origin. The separate
  [live-audit workflow](../.github/workflows/live-audit.yml) runs the rendered and
  geometry audits independently against production. For the geometry job, exit
  1 records a measured defect and exit 2 records unverified panels or states.
  Failed jobs and manually dispatched runs retain available screenshots for
  seven days.
- Responsive screenshots and independent visual review provide evidence for
  composition and interaction. The automated design contracts cover the
  specific rules they measure.
