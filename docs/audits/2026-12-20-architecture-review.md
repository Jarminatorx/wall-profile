# Architecture review and C2 audit

**Scope:** Whole module at `c9c24ff` (0.7.0 in `module.json`): the 17 runtime files at the root and the 5 in `compat/`. Read alongside `penumbra/scripts/compat/wall-profile.js`, `slow-doors/compat/wall-profile.js`, and Penumbra's `docs/architecture.md` and `docs/code-health-baseline.md`. Tests and macros were read for context only.
**Files reviewed:** 22
**Findings:** 0 critical, 7 major, 9 minor, 5 nits, 3 project conventions
**Scope tags:** 9 [local], 15 [cross-cutting]
**Previous audit:** `docs/audits/2026-12-16-c2-audit.md`. Its M1 to M5 and m1 to m7 have shipped. Its M6 (guards) is still open and reappears here as M7.

## Summary

The module is in good shape at the file level: no import cycles, raw flag access confined to `height-flags.js`, settings in one table, pure geometry tested in isolation, and 459 unit tests passing. The 9.1 average hides the distribution. The three files that carry the module's purpose score 5.42, 6.96 and 7.76, and they are also the three most-changed files.

Two themes dominate. First, Wall Profile is the shared library, yet it depends on its clients: it knows Slow Doors' edge markers, Penumbra's edge marker and Wall Murals' API, while its own API omits rules that both clients then copy. Second, the module has no layer between "pure geometry" and "libWrapper wrapper". The height model (a token's eye, a wall's bounds as sight uses them, an edge's band for a viewer, a sweep's span) lives inside the wrapper files, so every feature imports a sibling feature to reach it.

## Code Health baseline

`cs review <file> --output-format json`, `cs` on this machine, 2026-12-20.

| File | Lines | Code Health | Revisions |
|---|---|---|---|
| `shadow-strips.js` | 500 | 5.42 | 13 |
| `sight-wrappers.js` | 282 | 6.96 | 6 (+5 as `heights.js`) |
| `see-under.js` | 163 | 7.76 | 10 |
| `overlay.js` | 122 | 7.77 | 8 |
| `wall-scroll.js` | 129 | 7.90 | 4 |
| `wall-config.js` | 126 | 8.15 | 7 |
| `token-reveal.js` | 87 | 8.54 | 4 |
| `lean.js` | 126 | 8.67 | 7 |
| `compat/slow-doors.js` | 86 | 8.79 | 5 |
| `const.js`, `geometry.js` | 73, 100 | 9.38 | |
| `quality.js` | 51 | 9.48 | |
| `floor.js`, `height-config.js`, `height-flags.js`, `wall-profile.js` | | 9.68 | |
| `api.js`, `settings.js`, `wall-label.js`, four `compat/` files | | 10.00 | |

## Major

### M1. The shared library depends on its clients — Dependency Inversion / Inappropriate Intimacy `[cross-cutting]`
- **Where:** `compat/slow-doors.js:12-13,26-32,58-62,81-86`; `compat/penumbra.js:6-8`; `compat/murals.js:19-36`; `shadow-strips.js:82-96,99-103`; `see-under.js:62,98`; `wall-config.js:102,107`
- **What:** One fact, the height band of an edge, travels by three conventions: wall flags through the API, `edge.slowDoorsPieceBounds` (Slow Doors to Wall Profile) and `edge.heightBounds` (Slow Doors to Penumbra, read at `penumbra/scripts/soft-shadows.js:1765`, `directional.js:170`, `bounce.js:244`). Wall Profile recognises Slow Doors by id prefix, by three expando names and by a 16-character regex on the edge id, and it calls two client APIs (`managesWall`, `coversDoorSight`, `castsEyeShadow`) from inside its hot loops.
- **Why it matters:** Every new edge producer or mural-like feature means editing the library, and Slow Doors writes two markers that must stay in step with two readers in two other repos.
- **Direction:** Wall Profile owns one edge-bounds contract. Producers register through the API (the bounds of an edge, "I see under this wall myself", "I shadow this door for this source"), and Penumbra reads edge bounds through the same API it already uses for walls.

### M2. The API omits rules that both clients then copy — Once And Only Once `[cross-cutting]`
- **Where:** `slow-doors/compat/wall-profile.js:44-61,77-93,96-98`; `penumbra/scripts/compat/wall-profile.js:41-49,66-78`; inside this repo `sight-wrappers.js:155-159,219-221`, `shadow-strips.js:115,107`, `see-under.js:72,99`
- **What:** Slow Doors rebuilds the sweep-span rule (`sight-wrappers.js:169-184`), restates the inclusion rule as `blocksSpan` (`sight-wrappers.js:159`), derives the flag paths from the keys of `wallBoundsUpdate(null, null)` and finds Wall Profile's fieldset by input name. Penumbra copies the level-base rule of `floor.js:15-17` under the comment "Wall Profile's own rule, copied". "A wall's bounds as sight uses them" is three calls (scene switch, stored bounds, Default Wall Height) assembled at four sites here and once in each client; Penumbra's adapter applies the scene switch and Slow Doors' adapter leaves it to each caller.
- **Why it matters:** A change to the inclusion rule or the span rule lands in three repositories, and the two adapters already differ.
- **Direction:** One function returns the bounds sight uses, scene switch included. The API gains `blocks(span, bounds)`, `heightsChanged(changes)` and a `sweepSpan` that computes when nothing is recorded. Wall Profile publishes the client adapter as one file that both clients vendor unchanged.

### M3. `sight-wrappers.js` holds five subjects and every feature imports it — Divergent Change `[cross-cutting]`
- **Where:** `sight-wrappers.js:16-56` (token eye model), `58-67` (sweep spans), `69-79,137-150` (the viewer's elevation), `85-135` (perception refresh, darkness regions, light rebuild), `152-250` (nine wrappers), `252-282` (install and hooks)
- **What:** `eye(token)` is the most-used function in the module, and its home is the wrapper file. `shadow-strips.js:27`, `overlay.js:18`, `height-config.js:7`, `api.js:6` and `test/unit/stubs.mjs:3` all import the wrappers to reach the model.
- **Why it matters:** A UI file and a debug overlay load nine libWrapper handlers and their module state to compute one number, and the file changes for five unrelated reasons.
- **Direction:** Move the eye model, the sweep-span registry, the viewer state and the perception refresh into their own modules below the wrappers; the wrapper file keeps the wrapper functions and their table.

### M4. `shadow-strips.js` mixes pure geometry, the viewer model, Clipper, PIXI drawing and a benchmark — Large Class `[cross-cutting]`
- **Where:** `shadow-strips.js:48-164` (edge bands and the per-viewer record), `179-299,309-316` (strip quads, sector clipping, Clipper difference, point-in-polygon), `324-364` (cache and plan), `376-429` (silhouette sprites and a shader), `432-480` (two wrappers), `485-500` (benchmark)
- **What:** About 150 lines of host-free geometry (`stripQuads`, `clipHalfPlane`, `bearings`, `cutPolygon`, `insideFlat`) sit in the most Foundry-bound file, while `geometry.js` is the declared home of pure code. Ten test files load `clipper-lib` and the global stubs to reach them.
- **Why it matters:** The lowest-scoring and most-changed file is also the hardest to test in parts.
- **Direction:** Pure strip geometry joins the pure layer; the per-viewer record moves to the model; the file keeps planning, drawing and the two wrappers, with silhouettes in their own file beside `token-reveal.js`.

### M5. Facts about a sweep and a viewer travel as expando properties and one multi-role record — Action At A Distance / Temporary Field `[cross-cutting]`
- **Where:** `see-under.js:91` → `shadow-strips.js:122` (`poly.wpEye`); `see-under.js:113` → `overlay.js:110`, `shadow-strips.js:159` (`edge.wpPushed`); `wall-config.js:101-103` (`root._wpLiveWatch`); `shadow-strips.js:153` (`w.v`), `197` (`q.near` on an array), `304` (`info.quads`, `info.quadsKey`), `154`
- **What:** The sweep's span sits in a `WeakMap` (`sight-wrappers.js:59`) while the same sweep's eye and pushed edges ride on Foundry objects. The object `sourceInfo` returns is at once the model, the cache entry (`doors`, `doorIds`, `covered`), a memo slot for quads, and the value handed to callers of `api.sourceInfo`.
- **Why it matters:** The protocol between see-under, strips and the overlay exists only as property names, and an API caller can corrupt the cache.
- **Direction:** One sweep record (`span`, `eye`, pushed edges) in the existing `WeakMap`; an immutable per-viewer shadow model with the cache keys held beside it; the API returns a copy.

### M6. Edge classification is split between two features — Shotgun Surgery `[cross-cutting]`
- **Where:** `see-under.js:39-66` (`blockingSenses`, `blocksSightFrom`, `isPlainWall`); `shadow-strips.js:56-63` (`facesAway`), `80-109` (`edgeBand`); import at `shadow-strips.js:29`
- **What:** "Does this edge block this viewer like a solid wall, and with what band" is answered partly in see-under, partly in strips and partly in `compat/`. Strips imports its sibling feature to borrow the predicates. Penumbra's review found the same question answered by five wall collectors with drifting rules.
- **Why it matters:** A new sense type or edge kind means edits in three files here, then again in each client.
- **Direction:** One model module answers "the bounds of this edge for this viewer"; see-under, strips and the API (M1) all call it.

### M7. Guards against an incomplete Foundry surface remain — Defensive Programming Overreach `[cross-cutting]`
- **Where:** `shadow-strips.js:353,392-393,400-401,433-436`; `sight-wrappers.js:13,86-100,162-164,265`; `overlay.js:30-31,61-62`; `wall-label.js:25`; `height-config.js:25,29,65`; `wall-scroll.js:127`; `settings.js:32-34`; `lean.js:22-23`
- **What:** 29 optional chains each in `sight-wrappers.js` and `shadow-strips.js`, and 30 `globalThis.` reads across the module, test for objects V14 always supplies. `settingOr` restates a default that `game.settings.get` already returns; it exists because `test/unit/stubs.mjs:7` registers two of seventeen settings. This is M6 of the previous audit and step 6 of the plan.
- **Why it matters:** The guards hide real failures behind the plain height band and double the branch count CodeScene reports in the three hot files.
- **Direction:** Check the Foundry surface once at `init`, complete the stubs from the `SETTINGS` table, then delete the guards and `settingOr`.

## Minor

### m1. The public API mixes contract, internals, diagnostics and a benchmark switch — Interface Segregation `[cross-cutting]`
- **Where:** `api.js:27-64`
- **What:** 22 entries. Penumbra and Slow Doors call seven (`heightsApply`, `getWallBounds`, `wallBoundsUpdate`, `eye`, `sourceBounds`, `sweepSpan`, `floorAt`). `setBypass` switches the module off through the same object clients hold.
- **Direction:** Keep the contract at the top level and move diagnostics and benchmarks under `api.debug`.

### m2. Several names for one concept — Inconsistent Vocabulary `[cross-cutting]`
- **Where:** `height-flags.js:54` (`heightsOn`), `api.js:30` (`heightsApply`), flag `advancedVision`; `const.js:14` (`isEnabled` gates see-under and strips, while the height test at `sight-wrappers.js:155` ignores it); `wallBounds` / `effectiveWallBounds` / `getWallBounds` / Slow Doors' `wallBoundsData`; `{ b, t }` for spans beside `{ bottom, top }` for bounds; `info`, `view`, `seg`, `w.v`
- **Direction:** Fix a glossary with the model extraction (M3, M6) and rename once.
- **Decision (2026-12-20):** Two renames: `isEnabled` becomes `sightEffectsOn()`, and `w.v` becomes `w.vantage`. `wallBounds`, `effectiveWallBounds`, `heightsOn`, `eyeHeight`, `seg`, `view`, `sourceInfo` and its fields keep their names, as do `{ b, t }` for spans and every stored key and public API name. New public names say "bounds"; "band" stays internal.

### m3. `floorAt` takes a context bag for a provider that does not exist — Speculative Generality `[local]`
- **Where:** `floor.js:6-8,13-15,23-28`; callers at `shadow-strips.js:95,106`, `see-under.js:101`
- **What:** Callers pass `wall`, `edge` and `origin`; the function reads `level`, `poly` and `source`. The header points to a `compat/heightmaps.js` that is absent. `effectiveWallBounds` also lives in this file about floors.
- **Direction:** `floorAt(level)` with a small resolver for polygon and source; move the bounds function to the heights model.

### m4. Small geometry and lookup duplicates — Copy-and-Paste `[local]`
- **Where:** `geometry.js:64-71` and `lean.js:119-126` (the same crossing test with different endpoint rules); `geometry.js:27-30` and `93-95` (projection onto a segment); `shadow-strips.js:126,173` and `lean.js:66,76` (a source's origin); `see-under.js:73` and `sight-wrappers.js:188` (a sweep's object); `shadow-strips.js:48-51`, `sight-wrappers.js:162-164`, `see-under.js:74` (three Token tests); `wall-scroll.js:31` (`EPS`)
- **Direction:** One helper each; state the endpoint rule as a parameter.

### m5. `lean.js` reads settings and the canvas inside its math — Pure Function Opportunities `[local]`
- **Where:** `lean.js:21-38,46-52,96-99`; also `wall-scroll.js:33`, `wall-config.js:28,65`
- **What:** `leanFade(d)` reads a setting and `canvas.dimensions` for every wall of every viewer. Six one-line functions wrap a single `settingOr` call.
- **Direction:** Resolve `{ reach, rangePx }` once per viewer and pass it to pure functions; read settings by key at the call site.

### m6. Each cache has its own staleness signal — Mutable Global State `[cross-cutting]`
- **Where:** `shadow-strips.js:43-46,124-125` (`doorGeneration`, `coveredKey`, eye equality); `overlay.js:46-47,56,120` (`wallGeneration`); `shadow-strips.js:304,327` (quality key); teardown listeners at `wall-profile.js:59`, `overlay.js:121`, `wall-scroll.js:128`
- **What:** 24 module-level mutable bindings; two counters track the same event ("edges changed") in two files.
- **Direction:** One edge epoch and one teardown registry, as Penumbra plans with `host/edge-clock.js` and `host/lifetime.js`.

### m7. Wrapper and hook registration is spread over the entry file and the parts — Sequential Coupling `[cross-cutting]`
- **Where:** `wall-profile.js:28-40,47-54,59-78`; `sight-wrappers.js:252-282`; `overlay.js:117-122`; `wall-scroll.js:126-129`; `height-config.js:153-158`
- **What:** Twelve libWrapper targets are listed in two files, and `installHeightConfig` runs only when `installHeights` returns true, a result that depends on a private `installed` flag.
- **Direction:** Each part exports a declaration of its wraps and hooks; the entry file holds the ordered list.

### m8. The test stubs import the code under test — Fragile Fixture `[local]`
- **Where:** `test/unit/stubs.mjs:3-4`; `sight-wrappers.js:65-67`
- **What:** The fake sweep polygon calls the real `sweepSpan` and `setSpan`, and `setSpan` is exported for that purpose alone.
- **Direction:** The stub polygon runs the real `sweepInitialize` wrapper as Foundry would, or tests set spans through it.

### m9. `const.js` is a grab bag — Divergent Change `[local]`
- **Where:** `const.js:3-73`
- **What:** Module id, the bypass switch, `moduleActive`, the settings cache, the trace differ, `errorOnce` and `log`. The cache sits here and its table in `settings.js`.
- **Direction:** Settings access joins `settings.js`; logging gets its own file.

## Nits
- `geometry.js:64`, `see-under.js:47`, `overlay.js:40,49`, `height-flags.js:9`, `settings.js:9` `[local]` — exported, with no importer in source or tests.
- `shadow-strips.js:345,445` `[local]` — `drawPieces` always returns true and its caller tests the result.
- `see-under.js:1`, `shadow-strips.js:1`, `geometry.js:42` `[local]` — "(1)" and "(2)" number a list that appears nowhere.
- `sight-wrappers.js:35,47` `[local]` — the `levelsautocover` ducking rule came with Wall Height's contract; confirm a V14 module with that id exists or delete it.
- `sight-wrappers.js:248,277` `[local]` — the same wall-refresh `try`/`catch` twice.

## Project conventions
- `see-under.js:9`, `compat/murals.js:4`, `wall-config.js:93-94` `[local]` — comments carry version history ("Slow Doors 1.44.10", "since its 0.15.5", "used to wait").
- `floor.js:6-8` `[local]` — the comment describes planned Heightmaps work and a file that does not exist.
- Plan step 6, item M6 `[cross-cutting]` — stubs completed and guards removed; still open (M7 above).

## Clean
- **Import graph:** acyclic; `compat/` files import only `const.js`.
- **Flag access:** `flags["wall-profile"]` is read and written in `height-flags.js` only.
- **Settings:** one table, one registration loop, refresh levels named in data.
- **Error handling at boundaries:** every wrapper calls through and falls back to Foundry's behaviour; no exceptions used for control flow.
- **Inheritance and SOLID hierarchy rules:** no classes.
- **Switch statements, flag arguments, long parameter lists:** none of note outside local math.
- **Race hazards:** debounced saves, `AbortController` on form listeners, `WeakMap` caches keyed to object lifetimes.
- **Pure core:** `geometry.js`, `quality.simplify`, `token-reveal.fillHoles`, `wall-scroll.stepBounds` and `eyeHeight` take all inputs as arguments.
- **Tests:** 19 files, 459 tests pass.

## Target shape

Penumbra's five layers fit here at a smaller scale. Wall Profile's distinguishing layer is the model, since the model is what its clients consume.

```
wall-profile.js   composition root: the ordered list of parts
api.js            built from model/ only; diagnostics under api.debug
ui/               height-config, wall-config, wall-scroll, wall-label, overlay
vision/           height test and source wrappers, see-under, strips (plan, draw), silhouettes, token test
model/            heights (bounds as sight uses them), eye, edges (bounds per edge per viewer),
                  sweeps (span, eye, pushed), viewer, floor
host/             settings, wrap, perception refresh, edge epoch and teardown, log
core/             geometry, strip geometry and cutting, lean math, simplify, hole filling, step bounds
```

Rules, enforced by a unit test on the import graph as in `penumbra/tools/dependency-rules.mjs`: a file imports only from its own layer or a lower one; `core/` references no host global; `vision/` parts never import each other; `compat/` is imported only by `model/edges.js`; raw flags stay in one file; libWrapper stays in one file.

Sequence, each step releasable:

| Step | Work | Findings |
|---|---|---|
| 0 | Record the baseline above; add the dependency-rule test with today's breaches | |
| 1 | Move pure code into `core/` (strip geometry out of `shadow-strips.js`, lean math out of `lean.js`); merge the geometry duplicates | M4, m4, m5 |
| 2 | Extract `model/` from `sight-wrappers.js` and `floor.js`: eye, heights, sweeps, viewer; the two renames decided under m2 | M3, m2, m3 |
| 3 | Sweep record and per-viewer model replace the expando properties | M5 |
| 4 | `model/edges.js`, then the edge-bounds contract in the API; Slow Doors and Penumbra switch to it in the same release | M6, M1 |
| 5 | Complete the API (`blocks`, `heightsChanged`, computing `sweepSpan`, bounds with the scene switch); publish the client adapter; `api.debug` | M2, m1 |
| 6 | Complete the stubs, check the Foundry surface at `init`, delete guards and `settingOr` | M7, m8 |
| 7 | `host/` services: edge epoch, teardown registry, part declarations | m6, m7, m9 |

Steps 1 to 3 change no behaviour and no API. Steps 4 and 5 change the contract with both clients and belong in one coordinated release, as 0.8.0 was planned.
