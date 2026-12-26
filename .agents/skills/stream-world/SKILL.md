---
name: stream-world
description: Design, implement or regression-test Infinite Ride's procedural districts, roads, terrain, venue placement, streaming, origin rebasing and discovery map. Use for geography and world continuity, including long-distance validation.
---

# Stream the world

For web code and tests, use a checkout with the [browser study](../../../docs/starting-build.md) or its integrated successor. On main, see the [team brief](../../../docs/CODEX.md) for setup.

Read [the world plan](../../../docs/world.md) and the specific generator, renderer or journal files it references. For planning requests, give the dependency order, risks and acceptance checks without changing the runtime.

1. Record a reproducible case with the world seed, absolute metre coordinates, heading, direction of arrival and affected tile or stop ID. Compare the same place after eviction and reverse entry. Use seed 247 for the opening route.
2. Keep pure planning separate from rendering. Choose one owner per boundary link, fix its endpoints and tangents first, and sample terrain and collision from the same road profile. Generate decoration from independent random streams. Version any change that moves saved places or changes discovery coordinates.
3. Keep absolute coordinates in gameplay and persistent state. Subtract the origin before creating GPU floats. Check the parked bike, walking camera and venue transforms after a 512 m rebase. Preserve the existing landscape interface or update its consumers and tests together.
4. Queue ahead of travel and cover both exits at forks. Reject outdated worker replies by key and revision. Release retired geometry while retaining shared resources. Never call the discovery writer during generation or prefetch.
5. Run `node --test tests/landscape.mjs` and `npm test` from the repository root after implementation. Add a failing example for the change before relying on a new success case. Keep the old generator fixtures available when routing rules change.
6. Report measured logical distance, rendered distance, elapsed runtime and device separately. A graph traversal cannot establish sustained frame rate, stable memory or a ten-day play session. Include untested cases and the smallest reproducer for failures.

For a GitHub Pages target, use repository-relative ES modules and asset paths. Retain an offline seed and deterministic fallback for optional content. Coordinate changes to shared transforms or vehicle physics with their owners.
