# Edge-bounds contract across Wall Profile, Slow Doors and Penumbra

Read at Wall Profile `a1a2654`, Penumbra 0.55.0 (`main`, clean) and Slow Doors 1.47.42 (branch `vitest-native`, with uncommitted `packs/` changes).

## Today
- Slow Doors writes an edge's heights twice: `slowDoorsPieceBounds` for Wall Profile (`slow-doors.js:1363,1429`) and `heightBounds` for Penumbra (`:1353,1421`).
- Wall Profile reads the first in `compat/slow-doors.js`; Penumbra reads the second at four sites (`soft-shadows.js:1765`, `directional.js:170,197`, `bounce.js:244`).
- Slow Doors copies three Wall Profile rules in its adapter: the sweep span, `blocksSpan` and the flag paths. Penumbra copies the level-base rule.
- Wall Profile calls three client functions from its hot loops: Slow Doors' `managesWall`, Murals' `coversDoorSight` and `castsEyeShadow`.

## Decided
- **Wall Profile becomes a hard dependency** of Slow Doors and Penumbra (2026-12-20). Both list it under `recommends` today; each moves it to `requires` in its own step. The contract then lives in Wall Profile's API alone, and no marker stays on the edge.

## Ownership
- Slow Doors makes the edges: door pieces, lintels, reveal funnels and light copies. Their positions follow the door's state, which only Slow Doors knows.
- Wall Profile holds the heights of every edge, walls and registered edges alike, and answers every height question: bounds, eye, floor, span, "does this block".
- Penumbra reads heights from Wall Profile only. It learns nothing about Slow Doors.
- Later, outside this plan: eye height and body height as two values in Wall Profile; today one number serves both.
- Later, outside this plan: one home for all wall geometry, lintels and door pieces included. Slow Doors keeps making them until that is designed.

## Consequences of requiring it
- libWrapper becomes required for both clients too, since Wall Profile requires it. Both only recommend it today.
- Wall Profile conflicts with the Wall Height module, so a world that runs Wall Height can no longer run Slow Doors or Penumbra.
- Requiring it gives every caller the API. It gives a wall a height only where one is set: Default Wall Height ships as 0 (no top), and a scene with Advanced Vision off has no heights at all. The answer for those walls stays "full height".
- Each adapter loses its "Wall Profile is absent" branches; `from: "full height"` in Penumbra's adapter goes.

## Defaults taken, open to change
- **Registry key.** The registry in Wall Profile is keyed by edge id: sweeps clone edges, markers do not always survive, ids do.
- **Wall Murals.** Its repo is not on this machine. Its two questions keep working through `compat/murals.js` until someone reads it.

## Carried over from phase 1
- Branch `restructure-phase-1` holds phase 1 (seven commits, unmerged, unpushed, 472 tests passing). Step 1 branches from it.
- Layer names: `core/`, `host/`, `height-model/`, `vision/`, `ui/`. Only `core/` and `height-model/` exist as directories. All of them move under `scripts/` (shared layout, `wall-profile-restructuring.md`, Decisions).
- Naming rules still hold: no "band" in a new public name, say "bounds"; propose any rename before making it.
- The perception refresh still sits in `sight-wrappers.js`.
- `api.sourceInfo` returns a copy that still carries the cache keys `doors`, `doorIds`, `covered`; they go when diagnostics move under `api.debug`.
- `q.near` is still a property set on each quad array in `core/strips.js`.
- `tools/dependency-rules.mjs` records six breaches in `test/unit/dependency-breaches.json`; record the shorter list as breaches go.
- Baseline scores are in `docs/code-health-baseline.md`. Stop and report if a unit lowers a file's score.

## Step 1: Wall Profile 0.8.0 (additive)
- `api.registerEdge(id, { bottom, top, role, wallId })` and `api.unregisterEdge(id)`; `role` is `piece`, `lintel` or `light`.
- `api.edgeBounds(edge)` returns registered bounds, else the wall's bounds with the scene switch applied, else full height.
- `api.registerProvider(moduleId, { seesUnder(wallId), shadowsDoor(wallId, source), countsForLean(wallId) })` replaces the three calls outward.
- Every registry change advances one edge epoch; strips and the outline view read it in place of `slowDoors.edgesChanged`.
- `api.blocks(span, bounds)`, `api.heightsChanged(changes)`, a `sweepSpan` that computes when nothing is recorded.
- Every other height rule a client restates today moves in too: `api.wallConfigSection(root)` (Slow Doors finds Wall Profile's fieldset by input name), and `floorAt({ level })` as the one level rule.
- Token height gets no new API. `api.eye(token)` stays the one answer; each client subtracts the token's elevation for its own purpose, and its depth-times-grid fallback goes with the "Wall Profile is absent" branches.
- `height-model/edges.js` reads the registry first, then the old markers. No client needs to change for 0.8.0 to ship.
- `client/wall-profile-adapter.js`: one file both clients vendor unchanged; a unit test in each repo compares its copy with the published one.
- Diagnostics move under `api.debug`, old names kept as aliases. README documents the contract.

## Step 2: Slow Doors
- `module.json`: `wall-profile` and `lib-wrapper` move from `recommends` to `requires`, with Wall Profile 0.8.0 as the minimum.
- Vendor the adapter; delete `sourceSpan`, `blocksSpan`, `boundsPaths` and `touchesBounds` from `compat/wall-profile.js`.
- Register pieces, lintels and light copies at the two edge-building sites; unregister where edges are removed (`:990,1034`).
- Register the provider for `managesWall`.
- Its look-down on door walls (`slow-doors.js:2929-3023`) keeps its place but takes its eye, floor and push factor from the API, with no arithmetic of its own.
- Keep writing both old markers. Its own sweep code (`:2893,3130,3529`) reads through the adapter.

## Step 3: Penumbra
- `module.json`: `wall-profile` and `lib-wrapper` move from `recommends` to `requires`, with Wall Profile 0.8.0 as the minimum.
- Its paused step 3 builds `host/heights.js` on the vendored adapter; the four `edge.heightBounds` reads become `edgeBounds(edge)`.
- `baseElevation`, the copied level rule, goes.

## Step 4: Removal
- Slow Doors stops writing both markers; it names the Penumbra release of step 3 as the minimum Penumbra version.
- Wall Profile deletes `compat/slow-doors.js` and `compat/penumbra.js`, then the `api.debug` aliases.

## Order and gates
- Each step is one release of one module, and each leaves the other two working at their current versions.
- Tests first in each repo: characterisation tests pin what the four Penumbra sites and Slow Doors' sweep tests return today.
- Each unit gets `npm test`, a C2 audit and a Code Health comparison, as in phase 1.

## Before starting
- Merge or keep `restructure-phase-1`; step 1 builds on it.
- Slow Doors' `vitest-native` branch and its dirty `packs/` need settling before step 2.
