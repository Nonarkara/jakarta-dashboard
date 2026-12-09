#!/bin/bash
# Point git at the tracked hooks in .githooks/ (secret scan + design law).
# Run once after cloning.
set -euo pipefail
cd "$(dirname "$0")/.."
git config core.hooksPath .githooks
echo "hooks installed: core.hooksPath = $(git config core.hooksPath)"
