#!/usr/bin/env bash
# Paper Cut Kit setup: check tools, install dependencies, run the Smoke_Test.
# Safe to re-run: every step converges to the same state.
set -euo pipefail

cd "$(dirname "$0")"

fail_tool() {
  # $1 tool, $2 required version, $3 install link, $4 reason
  echo "Error: $1 $4. Required: $1 $2 or later." >&2
  echo "Install $1: $3" >&2
  exit 1
}

fail_step() {
  echo "Setup failed at step: $1" >&2
  exit 1
}

echo "Step 1/4: checking Node.js and pnpm"

if ! command -v node >/dev/null 2>&1; then
  fail_tool "Node.js" "20" "https://nodejs.org" "is not installed"
fi
node_version="$(node --version 2>/dev/null || true)"
node_major="${node_version#v}"
node_major="${node_major%%.*}"
if ! [[ "$node_major" =~ ^[0-9]+$ ]] || [ "$node_major" -lt 20 ]; then
  fail_tool "Node.js" "20" "https://nodejs.org" "version ${node_version:-unknown} is too old"
fi

if ! command -v pnpm >/dev/null 2>&1; then
  fail_tool "pnpm" "9" "https://pnpm.io/installation" "is not installed"
fi
pnpm_version="$(pnpm --version 2>/dev/null || true)"
pnpm_major="${pnpm_version%%.*}"
if ! [[ "$pnpm_major" =~ ^[0-9]+$ ]] || [ "$pnpm_major" -lt 9 ]; then
  fail_tool "pnpm" "9" "https://pnpm.io/installation" "version ${pnpm_version:-unknown} is too old"
fi

echo "Found Node.js $node_version and pnpm $pnpm_version"

echo "Step 2/4: installing dependencies (pnpm install)"
pnpm install || fail_step "dependency installation (pnpm install)"

echo "Step 3/4: running the Smoke_Test (pnpm smoke)"
pnpm smoke || fail_step "Smoke_Test (pnpm smoke)"

echo "Step 4/4: setup complete"
echo
echo "Next steps:"
found=0
for dir in my_apps/*/; do
  [ -d "$dir" ] || continue
  app="$(basename "$dir")"
  echo "  Start $app:  pnpm --filter $app dev"
  found=1
done
if [ "$found" -eq 0 ]; then
  echo "  No Demo_Apps found in my_apps/."
fi
echo "  Build your own app: see the README section \"Create your own app\"."
