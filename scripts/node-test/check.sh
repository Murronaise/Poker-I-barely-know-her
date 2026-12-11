#!/usr/bin/env bash
# Linux-sandbox checks: tests (node shim), then type check and lint one at a time
# across all worktrees (flock), because the sandbox has little memory.
cd "$(git rev-parse --show-toplevel)" || exit 1
echo "== tests"; node --experimental-strip-types --no-warnings --import ./scripts/node-test/register.mjs scripts/node-test/run.mjs | tail -8 || exit 1
echo "== tsc"; flock /tmp/pt-heavy.lock node node_modules/typescript/bin/tsc --noEmit -p . || exit 1
echo "== eslint"; flock /tmp/pt-heavy.lock node node_modules/eslint/bin/eslint.js src || exit 1
echo "ALL CHECKS PASSED"
