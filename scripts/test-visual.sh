#!/bin/sh
# Runs the screenshot tests in the official Playwright image (Linux), on a Mac and in CI.
# So the fonts and the rendering are the same everywhere. Arguments go to `playwright test`.
# The container keeps its own node_modules in a Docker volume: the macOS binaries do not run on Linux.
set -e
cd "$(dirname "$0")/.."
VERSION=$(node -p "require('@playwright/test/package.json').version")
docker run --rm --init --ipc=host \
  -v "$PWD":/work -v pitch-please-node-modules:/work/node_modules -w /work \
  -e CI \
  "mcr.microsoft.com/playwright:v$VERSION-noble" \
  sh -c 'npm ci --no-audit --no-fund --loglevel=error && npx playwright test "$@"' -- "$@"
