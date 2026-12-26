---
name: release-ride
description: Verify Infinite Ride as a static GitHub Pages project under /infiniteride/. Use for release readiness, mobile and desktop performance, browser smoke tests, asset delivery, deployment verification and rollback planning.
---

# Verify a Pages release

For web code and tests, use a checkout with the [browser study](../../../docs/starting-build.md) or its integrated successor. On main, see the [team brief](../../../docs/CODEX.md) for setup.

Read [the launch guide](../../../README.md), [the release plan](../../../docs/build-plan.md) and [the asset budgets](../../../docs/assets.md). Run from the repository root with Node.js 22+ and Python 3. Rehearse the project prefix in an isolated directory. Stop the server with Ctrl+C.

```sh
node --version
npm test
git rev-parse HEAD
git status --short
(
  set -eu
  site=$(mktemp -d)
  trap 'rm -rf "$site"' EXIT
  mkdir "$site/infiniteride"
  cp -R index.html .nojekyll web "$site/infiniteride/"
  python3 -m http.server 8080 --bind 127.0.0.1 --directory "$site"
)
```

1. Open `http://127.0.0.1:8080/infiniteride/` in a fresh profile. Disable cache, block third-party requests and inspect errors, response types, paths, missing media and decoder files. Check actual tracked files for correct case, licence notices and LFS placeholders. The local rehearsal copies runtime files only. Branch-root Pages can expose other tracked files too.
2. Test desktop keyboard and trackpad, touch phone in both orientations and tablet. Ride to B-Side, park, walk, photograph, sell once, strum, work, remount and take a turn at the fork. Reload and verify the journal, cash and hidden map areas. Exercise multi-touch steering with braking, tab suspension and storage denial. Use [player tests](https://github.com/JEDIx420/infiniteride/blob/pages-study/tests/player.mjs) to isolate failures.
3. Profile WebGL 2 and the CPU fallback separately. Repeat the same route across a tile boundary and back. Record device, browser, viewport, pixel ratio, quality, cold launch time, transferred bytes, median and p95 frame time, peak memory estimate and any stalls. Compare against 16.7 ms at 60 fps or 33.3 ms at 30 fps. Mobile targets are 3 MB compressed startup, 12 MB cumulative to first play, 96 MiB textures and 192 MiB estimated total GPU resources. Measure compressed transfer on Pages or a compression-enabled host. Python's static server sends uncompressed responses.
4. For a requested deployment, verify the configured Pages source and prior working revision. The branch setup uses `main`, `/ (root)` and `.nojekyll`. Check the deployment result for the intended commit, then repeat a cold launch and save/reload at the reported live URL. On failure, identify the offending revision and propose a revert through the same release process.

Return the revision and working-tree state, test counts, device matrix, measurements, screenshots, unresolved blockers and last known good revision. Label local checks, emulation and live verification separately. Mark untested devices explicitly.
