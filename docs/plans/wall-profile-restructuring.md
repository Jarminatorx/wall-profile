# Plan: Wall Profile restructuring and the client contract

Written 2026-12-20 against `c9c24ff`. Finding ids refer to `docs/audits/2026-12-20-architecture-review.md`.

## Decisions
- Wall Profile goes first. Penumbra pauses before its step 3 (`host/heights.js`) until phase 2 here ships.
- The new contract is additive. Old edge markers keep working until phase 5.
- Penumbra's steps 0 to 2 (layers, `core/` moves, flags) may continue; they touch no heights.
- Layer names (2026-12-20): the review's `model/` is `height-model/` here and its `host/` keeps the name `host/` (first renamed `foundry-host/`, reverted the same day). `vision/`, `ui/` and `core/` keep their names. `compat/` goes in phase 5, once clients register through the API.
- Edge signal and adapter (2026-12-22): Wall Profile fires `wallProfile.edgesChanged` and takes `api.edgesChanged()` and the provider answer `readsLightEdges`. Penumbra listens to the hook and Slow Doors fires none of its own. Neither client carries the adapter, so `client/wall-profile-adapter.js`, its test and its README paragraph are deleted ahead of the joint release. Phase 5 has one item left: Wall Murals registers, and `compat/murals.js` goes.
- Shared layout (2026-12-20): Slow Doors, Wall Profile and Penumbra share one layout. All source sits under `scripts/`: `core/`, `host/`, `ui/`, and the entry file with the API at the top. The layers between `host/` and `ui/` are each module's own. `host/` is everything the module can rely on being there: Foundry, PIXI and the required modules. An optional module is outside it. `tools/dependency-rules.mjs` still says `foundry-host` and takes the same rename. No module has a `compat/` directory or an adapter file. A required module is called through its API from the one `host/` file that needs it; an optional module is asked from the one file that uses the answer. The files ship as written, and `src/` would promise a build step. For Wall Profile this means: every source file and layer directory moves under `scripts/`, with the `esmodules` path in `module.json`, the release list and the paths in `tools/dependency-rules.mjs`. `height-model/` and `vision/` are Wall Profile's own layers. The client adapter goes (2026-12-20): the API is the contract, and each client's `host/heights.js` calls it directly. `client/wall-profile-adapter.js`, its entry in the release zip and the README's Client adapter paragraph are deleted once Slow Doors and Penumbra have each released without their copy. `lib-wrapper.js` moves to `host/` as planned. `tokenvisibility.js` is one `isActive` question with one caller and moves beside the token-hiding code that asks it. `murals.js` goes when Wall Murals registers as a provider (phase 5). `compat/` is then empty and is deleted.

## Phase 1: Wall Profile internals (no behaviour or API change)
- Record the Code Health baseline; add the import-rule test with today's breaches.
- Move pure code into `core/`: strip geometry, cutting, lean math. Merge geometry duplicates (M4, m4, m5).
- Extract `height-model/` from `sight-wrappers.js` and `floor.js`: eye, heights, sweeps, viewer (M3, m3).
- Two renames only (m2): `isEnabled` becomes `sightEffectsOn()`; `w.v` becomes `w.vantage`. Every other name stays, including `wallBounds`, `effectiveWallBounds`, `heightsOn`, `eyeHeight`, `seg` and `sourceInfo`.
- One sweep record and an immutable per-viewer model replace `wpEye`, `wpPushed`, `w.v`, `info.quads` (M5).
- `height-model/edges.js` answers "the bounds of this edge for this viewer" (M6).

## Phase 2: Contract additions in Wall Profile (release 0.8.0)
- Edge-bounds contract: producers register the bounds of an edge, "I see under this wall", "I shadow this door for this source" (M1).
- API gains `blocks(span, bounds)`, `heightsChanged(changes)`, a computing `sweepSpan`, and bounds with the scene switch applied (M2).
- Diagnostics and benchmarks move under `api.debug`; old names stay as aliases for one release (m1).
- Publish one client adapter file for both clients to vendor unchanged.
- Wall Profile still reads `slowDoorsPieceBounds` and calls the client APIs.
- README documents the contract.

## Phase 3: Penumbra resumes
- Its steps 3 and 4 build `host/heights.js` and `host/occluders.js` on the new API and the vendored adapter.
- Edge bounds come from the API; `edge.heightBounds` reads go.

## Phase 4: Slow Doors
- Vendor the adapter; delete its copies of the span, inclusion and flag-path rules.
- Register door pieces, lintels and managed walls through the API.
- Keep writing both old markers until Penumbra's phase 3 has shipped.

## Phase 5: Removal
- Slow Doors stops writing `slowDoorsPieceBounds` and `heightBounds`.
- Wall Profile deletes `compat/slow-doors.js`, `compat/penumbra.js` and the `api.debug` aliases.
- Wall Murals registers through the same contract; `compat/murals.js` goes then.

## Phase 6: Wall Profile cleanup (any time after phase 1)
- Complete the stubs from the `SETTINGS` table; check the Foundry surface at `init`; delete guards and `settingOr` (M7, m8).
- `host/` services: one edge epoch, one teardown registry, part declarations in the entry file (m6, m7, m9).

## Gates
- Each phase leaves every module releasable with its tests passing.
- Each logical unit gets a C2 audit of its diff and a Code Health comparison with the baseline.

## Open questions
- Wall Murals' repo was not read; its use of the lean API and its readiness for phase 5 need checking.
- Slow Doors has no restructuring plan; phase 4 is a contained change to `compat/` and its edge-writing sites.
