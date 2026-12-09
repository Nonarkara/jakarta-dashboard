#!/bin/bash
# Verify locally, stamp and deploy, then verify the exact deployed build.
# A release deploys only committed work: an uncommitted tree means the bytes on
# the edge cannot be traced back to a commit.
set -euo pipefail
cd "$(dirname "$0")/.."

# Serialize deploys: two agents deploying over each other leave the edge with
# bytes that cannot be traced to one commit. mkdir is atomic on POSIX.
LOCK="$(git rev-parse --path-format=absolute --git-common-dir)/jakarta-deploy.lock"
if ! mkdir "$LOCK"; then
  echo "release refused: another deploy holds the lock" >&2
  echo "if no deploy is actually running (a SIGKILL left this behind): rmdir $LOCK" >&2
  exit 1
fi
# After the deploy step, any failure leaves the edge live with an unverified
# stamp; the operator must see that state, not just a bare non-zero exit.
DEPLOYED_BUILD=""
RELEASE_SOURCE="$(git rev-parse HEAD)"
STAMPED=(public/app.js public/index.html public/research.html public/dashboard.html public/dashboard.js)
on_exit() {
  local code=$?
  if [ -f "$LOCK/inputs.json" ]; then
    if [ "$code" -ne 0 ] && [ -z "$DEPLOYED_BUILD" ] &&
      [ "$(git rev-parse HEAD)" = "$RELEASE_SOURCE" ] &&
      node scripts/release-snapshot.mjs check "$LOCK/inputs.json"; then
      # Only discard this attempt's stamp if all frozen inputs still match.
      git restore --source="$RELEASE_SOURCE" --worktree -- "${STAMPED[@]}" || true
    fi
    unlink "$LOCK/inputs.json"
  fi
  if [ -f "$LOCK/stamp-index" ]; then unlink "$LOCK/stamp-index"; fi
  rmdir "$LOCK" 2>/dev/null || true
  if [ "$code" -ne 0 ] && [ -n "$DEPLOYED_BUILD" ]; then
    echo "release FAILED after the bytes went live at ${DEPLOYED_BUILD}." >&2
    echo "The stamp commit records what reached the edge; it is not a verdict." >&2
    echo "Fix the failing check, then release again — do not redeploy by hand." >&2
  fi
  exit "$code"
}
trap on_exit EXIT

check_clean() {
  if [ "$(git rev-parse HEAD)" != "$RELEASE_SOURCE" ]; then
    echo "release refused: HEAD changed during verification." >&2
    exit 1
  fi
  # Untracked files under public/ and src/ ship with `wrangler deploy` too, so
  # they count as uncommitted: the edge must match a commit exactly.
  if ! git diff --quiet || ! git diff --cached --quiet || [ -n "$(git ls-files --others -- public src)" ]; then
    echo "release refused: uncommitted changes. Commit, then deploy." >&2
    git diff --stat >&2
    exit 1
  fi
}
check_clean
if [ -z "${RELEASE_AGENT:-}" ]; then
  echo "warning: RELEASE_AGENT is unset; release commits will say 'unattributed-release'." >&2
  echo "         Run as: RELEASE_AGENT=<your-name> npm run release" >&2
fi
# ONE definition of green. gate-local.sh is what CI runs on every push and
# what the release runs on every candidate, so a gate cannot live in one and
# not the other: that drift is how the chrome census went missing from CI
# while the release still ran it, and how a release could ship with a gate
# whose own falsifier had never been exercised.
#
# It covers, in order: the secret scan, npm ci, typecheck, the local contract
# checks, the whole test suite, the spatial gate AND its falsifier, the chrome
# census AND its falsifier.
bash scripts/gate-local.sh
# Builder is not auditor: UI that no second agent reviewed does not ship.
node scripts/check-review-receipt.mjs
# Minutes passed since the first check; a parallel agent may have dirtied the
# tree meanwhile. The committed-work guarantee must hold at the deploy moment,
# not only at the gate.
check_clean
npm run stamp
CANDIDATE_BUILD="$(node --input-type=module -e 'import {readFileSync} from "node:fs"; console.log(readFileSync("public/app.js", "utf8").match(/const ATLAS_BUILD_TAG = "([^"]+)"/)[1])')"
node scripts/release-snapshot.mjs write "$LOCK/inputs.json"
RELEASE_GATE=1 npx wrangler deploy

# From here on the edge is live: remember the build so a later failure can say so.
DEPLOYED_BUILD="$CANDIDATE_BUILD"
if [ "$(git rev-parse HEAD)" != "$RELEASE_SOURCE" ]; then
  echo "release receipt refused: HEAD changed during upload." >&2
  exit 1
fi

node scripts/release-snapshot.mjs check "$LOCK/inputs.json"

# The stamp rewrites the asset cache-busters, so the tree is dirty by design once
# a deploy runs. Commit exactly those four stamped files now, straight after the
# deploy and BEFORE verification, so that the commit that records what went to
# the edge exists even when a later check fails. Verification used to run first,
# so a single failing smoke aborted the run after the bytes were already live and
# left the stamp uncommitted — a dirty tree that refused the next release. The
# stamp is a fact about the deploy, not a verdict on it.
#
# Build the receipt from verified index blobs and update HEAD only if its
# parent is still the tested source. A parallel working-tree change after the
# hash check cannot alter that tree, and unrelated staged work stays outside it.
if ! git diff --quiet HEAD -- "${STAMPED[@]}"; then
  STAMP_TREE="$(
    export GIT_INDEX_FILE="$LOCK/stamp-index"
    git read-tree "$RELEASE_SOURCE" &&
      git add -- "${STAMPED[@]}" &&
      node scripts/release-snapshot.mjs check-index "$LOCK/inputs.json" "${STAMPED[@]}" &&
      git write-tree
  )"
  STAMP_COMMIT="$(git commit-tree "$STAMP_TREE" -p "$RELEASE_SOURCE" -m "chore: stamp build $DEPLOYED_BUILD" -m "Agent: ${RELEASE_AGENT:-unattributed-release}")"
  git update-ref -m "release stamp $DEPLOYED_BUILD" HEAD "$STAMP_COMMIT" "$RELEASE_SOURCE"
  git reset --quiet HEAD -- "${STAMPED[@]}"
fi

node scripts/release-snapshot.mjs check "$LOCK/inputs.json"
ATLAS_URL="${ATLAS_URL:-https://jakarta.nonarkara.org}"
EXPECTED_BUILD="$(node --input-type=module -e 'import {readFileSync} from "node:fs"; console.log(readFileSync("public/app.js", "utf8").match(/const ATLAS_BUILD_TAG = "([^"]+)"/)[1])')"
export EXPECTED_BUILD
# Require matching bytes on the canonical hostname and then the custom domain.
node scripts/verify-deployed-bytes.mjs
ATLAS_BASE="$ATLAS_URL" npm run smoke
ATLAS_URL="$ATLAS_URL" node scripts/smoke-official-networks.mjs
ATLAS_URL="$ATLAS_URL" node scripts/smoke-water-context.mjs
ATLAS_URL="$ATLAS_URL" npm run smoke:api
ATLAS_URL="$ATLAS_URL" node scripts/smoke-haze.mjs

npm run smoke:dashboard
# Read the deployed page, not its source. This is the only gate that can see a
# control which renders correctly and swallows its own clicks, or a chart whose
# bars no longer track their values.
#
# It drives the one shared Chrome. Under load that browser can die mid-run —
# "Target page, context or browser has been closed" — which is a transport
# death, not a verdict on the page. It has failed two releases that way,
# after the bytes were already live and correct. So it is tried twice: a
# browser that dies is restarted and the audit runs again, and only a second
# failure is a failure.
run_browser_gate() {
  local label="$1"; shift
  local attempt=1
  while [ "$attempt" -le 2 ]; do
    if "$@"; then return 0; fi
    if [ "$attempt" -eq 2 ]; then
      echo "FAIL — $label failed twice; the second failure is the verdict." >&2
      return 1
    fi
    echo "  · $label: the browser died or the run failed; retrying once." >&2
    attempt=$((attempt + 1))
  done
}
run_browser_gate "the rendered audit" env ATLAS_URL="$ATLAS_URL" node scripts/audit-rendered.mjs

# The MSH record is measured on the DEPLOYED build — it names that build, and
# the law asks for the pixels at 390, 1024 and 1440 on every route. It cannot
# be captured before the deploy, and a record that names an older build is a
# receipt for a page that is not there: the last one went stale for two days
# and nobody noticed, because nothing said so. So it is captured here, against
# what just shipped.
#
# It is captured into a scratch directory and only moved into docs/msh when
# the capture completes: a browser that dies half way through must not leave a
# half-written record behind, and must not leave the tree dirty for the next
# release. If it cannot be captured at all, the release says so loudly and
# fails — a record that is stale is a record that is a lie, and the build it
# names is printed so nobody has to guess which one.
MSH_SCRATCH="$(mktemp -d)/msh"
if node scripts/msh-evidence.mjs "$ATLAS_URL" "$MSH_SCRATCH"; then
  rm -rf docs/msh
  mkdir -p docs/msh
  cp -R "$MSH_SCRATCH/." docs/msh/
  git add -- docs/msh
  git commit -q -m "docs: record the MSH evidence for the deployed build" -m "Agent: ${RELEASE_AGENT:-unattributed-release}" -- docs/msh
else
  echo "FAIL — the MSH record could not be captured." >&2
  echo "  It still names an older build than the one that just shipped." >&2
  echo "  Shipped build: $(node --input-type=module -e 'import {readFileSync} from "node:fs"; console.log(readFileSync("public/app.js", "utf8").match(/const ATLAS_BUILD_TAG = "([^"]+)"/)[1])')" >&2
  echo "  The record names: $(grep -m1 -o 'jakarta-atlas-[0-9a-z-]*' docs/msh/MSH-EVIDENCE.md || echo nothing)" >&2
  rm -rf "$(dirname "$MSH_SCRATCH")"
  exit 1
fi
rm -rf "$(dirname "$MSH_SCRATCH")"
node scripts/release-snapshot.mjs check "$LOCK/inputs.json"

echo "released ${EXPECTED_BUILD}; working tree:"
git status --short
