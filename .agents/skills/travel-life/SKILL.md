---
name: travel-life
description: Build and verify Infinite Ride stops, dismounting and walking, camera sales, café laptop sessions, discovery journals, save recovery and the optional travel economy.
---

# Make a stop worth remembering

Read [the player's day](../../../docs/design.md) and [assembly instructions](../../../docs/CODEX.md). In a web checkout inspect `web/main.js`, `web/venues.js`, `web/journal.js`, `web/map.js` and `tests/player.mjs`. Run `node --test tests/player.mjs` before and after a change.

- Define the entry position, safe exit, seat or standing anchors and ownership of bike, helmet, case, camera and laptop. Only park near rest. Check clearance on both sides. Preserve a separate parked pose when the rider walks, seats, changes scene or crosses an origin.
- Give each action explicit start, cancel, settle and resume behaviour. Release controls during transitions. Reconcile once after interrupted animation or reload. Keep the rider's possessions singular. Keep an exit route even if a seat becomes unavailable.
- For work use active seconds and an integer money ledger. Test 30 s → ₹375 and 60 s → ₹750, with zero change while hidden. A live set pays ₹350 once. A saved print pays ₹250 once and remains viewable. Test reload, duplicate delivery and failure during save. A rider with zero cash and fuel can still continue.
- Photograph the rendered scene without HUD. Keep the image local. Tie its ID to time, position and sale metadata. Commit the buyer, receipt and balance atomically. On quota failure leave the original available for export and disclose unsaved state.
- Discovery follows the player on foot or on the bike. Prefetched terrain, camera orbit, a parked-bike bearing and another player's visit never reveal roads. Compare the same fork before and after a detour, restart and negative-coordinate rebase.

Return a state trace, before/after balances, IDs of test receipts, map evidence and refresh results. Separate proven behaviour from proposed improvements.
