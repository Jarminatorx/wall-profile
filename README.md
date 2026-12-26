# Wall Profile

Wall and token heights, and vision that respects them the way real walls do. FoundryVTT V14.

Wall Profile takes the place of [Wall Height](https://github.com/theripper93/wall-height), which stopped at Foundry 13. It keeps its heights under its own flags, so scenes made for Wall Height load with full-height walls. Other modules read the heights through its API.

## What it does

**Wall and token heights.** A wall's window has a Wall top and Wall bottom; a wall blocks sight, light and movement only within that band. A token sees from its eye (its elevation plus its token height: its own Token height, or worked out from its size). Lights and sounds with Advanced lighting are stopped by walls according to their own elevation and Range top; the rest follow the eye of the token you control, or use their own range while you control none. Door controls and door art show only for doors around that eye. The scene's window has an Advanced vision switch (on by default). Walls with a height show it on the walls layer ("10 / 0").

**Seeing under raised walls.** A wall whose bottom is above the floor blocks a token whose eye is inside the wall's height band. Looking under it, the token now sees the floor beyond, out to where its line of sight under the wall meets the floor. That is further the closer the eye is to the wall's bottom: a wall 200 px away with its bottom at 10 ft, seen from an eye at 16 ft, uncovers the floor out to 200 × 16 / 6 ≈ 533 px. This is Foundry's real line of sight, so tokens over there are seen too.

- An eye below the wall's bottom or above its top: it sees under or over.
- An eye exactly at the bottom: the wall blocks.
- Floor: the level's base (see Floors).
- Only token sight. Movement, lights and sound follow the plain height band.
- Proximity and Reverse Proximity sight walls follow the same rules wherever they block that token (Foundry's own threshold test); where they let it see through, nothing changes. Limited (glass) walls follow the plain height band.
- Slow Doors' door walls: seeing under them is Slow Doors' own (in every state); strips and token hiding are still this module's, except for a door Wall Murals shadows itself for that token.

**Shadow strips behind walls lower than the eye.** Looking over a low wall, the floor just behind it is hidden, out to where the line of sight over its top comes down to the floor: (eye − floor) / (eye − top) times the wall's distance. A 6 ft eye over a 3 ft wall loses the floor out to twice the wall's distance; from 50 ft up, a thin band. Over a raised partition seen from above, the floor shows under it, then the hidden band behind it.

- The strips are cut out of each token's vision as it's drawn: they look like Foundry's fog (dimmed if explored, dark if not) and aren't explored. Another token that sees that floor still sees it.
- Tokens are hidden when their whole height is behind a wall: in a strip unless their top (its token height, which is also its eye) rises above the line of sight over the wall, and floating behind a raised wall unless they show under or over it. With Alternative Token Visibility active, which tokens are seen is left to it.

**Tokens over walls.** A token whose top rises above the line of sight over a wall is seen, and drawn above the fog of the strip it stands in: its own art (by its alpha) shows, never explored, the floor around it stays hidden. Tokens are fully seen or fully hidden.

**Floors.** The floor is the base elevation of the level the token's sight is on (the sweep's own level, not the level you're viewing; 0 without levels). Slow Doors follows the same rule. A provider can give the ground instead (`groundBehind`).

**Wall heights from the canvas.** On the walls layer, hover a wall: Shift + wheel raises or lowers its Wall Top, Alt (Option) + wheel its Wall Bottom, one unit a notch. Hovering one of several selected walls changes them all. The numbers on the wall follow at once, and the change is saved when the wheel stops.

**The wall's window.** With a wall's window open, the wall stays live on the canvas (drag its points, see its numbers), and each change in the window is saved as you make it.

## When it applies

In scenes with Advanced vision on (the default). Elsewhere, Foundry's own vision, untouched.

## Settings

- **Wall Profile** (world): on by default. Off: walls block by their height band only (no seeing under, no strips).
- **Show Wall Heights** (world): on by default. Top / bottom written along walls on the walls layer.
- **Default Wall Height** (world): 0. A wall with no top of its own stops this high above its bottom, or above its level's floor when it has no bottom; a token whose eye rises above it sees over it. 0: such walls are as tall as the sky. The wall's window, the wheel and the labels show the wall's own heights.
- **Automatic Token Height** (world): on by default. Eye height from the token's size × **Token Height Multiplier** (world, 0.89) × grid distance. Off: **Default Token Height** (world, 6). A token's own Token height wins.
- **Advanced Lighting Everywhere** (world): on by default. Every light and sound uses its own height range.
- **Quality** (client): High (default), Medium, Low. Lower levels draw strips coarser (rougher edges, no slivers thinner than a few pixels) for slower computers; strips still update every time a token's sight changes, and nothing a player can make out changes.
- **Show Height Outlines** (client): Off, My tokens, or Every token (GM). Outlines shadow strips (orange) and the walls a token sees under (cyan). Every token works out vision for tokens that aren't seeing for you, just for this view, and draws theirs fainter.
- **Lean Over Low Walls** (world): on by default. Strips behind low walls (and token hiding) are worked out from the edge of the token nearest each wall, less **Lean Inset** (world, 0.5 ft), as if leaning over.
- **Lean Range** (world): 20 ft. The lean fades out by this distance from the wall.
- **Eye Height From Token Depth** (world): on. A token's eye height follows its Z size (Z 2: just under 10 ft).
- **Scroll Wall Heights** (client): on by default. Shift / Alt + wheel over a wall changes its top / bottom.
- **Live Wall Points** (client): on by default. With a wall's configuration window open, the wall stays on the canvas, so its points can be dragged and its heights stay on it; the window's changes show once saved. Off: Foundry's preview copy (shows unsaved changes, no dragging), with the heights added to it.
- **Apply Wall Changes Immediately** (client): on by default. Each change in a wall's window is saved as it's made. Stands aside while Slow Doors' setting of the same name is on.
- **Debug Logging** (client).

## Works with

- **libWrapper** (required).
- **Wall Height**: declared a conflict. Disable it; its data is not read.
- **Alternative Token Visibility** (not needed): if active, it decides which tokens are seen; this module then only shapes vision and fog.
- **Slow Doors**: its door pieces (open leaves, sliding panels) and lintels (the wall above or below a doorway while the door is open or moving) throw shadow strips like walls, worked out again every frame a door moves. Reveal funnels and light-only copies stay Slow Doors' own, as do seeing under pieces and lintels and whether they block sight. Seeing under a door wall itself is left to Slow Doors, so doors look the same with or without this module. Slow Doors registers its edges and its answers through the API (below); a Slow Doors that registers nothing has its edges treated as plain walls.
- **Penumbra**: light-only edges (registered with the role `light`) are left alone.
- **Wall Murals**: a door it shadows for a viewer throws no strip for that viewer, and a wall whose mural casts the eye shadow counts for the lean. It answers through its own `coversDoorSight` and `castsEyeShadow`.
- **Heightmaps**: its terrain sight edges are left alone.

## API

Other modules read and write heights only through `game.modules.get("wall-profile")?.api`, so they never depend on how Wall Profile stores them. Wall Profile attaches the API at `init`; a caller asks for it at each call. Wall Profile answers every height question: the bounds of a wall or an edge, a token's eye, the floor, a sweep's span and whether an edge stops it.

Heights:
- `heightsApply(scene?)`: whether heights apply in the scene (its Advanced Vision; the viewed scene by default).
- `getWallBounds(wall, context?)`: `{ bottom, top }` for a Wall placeable or WallDocument; ±Infinity for no limit. A wall with no top gets Default Wall Height, counted from its bottom or, with no bottom, from the floor of `context` (`{ level }` or `{ poly }`; the viewed level without one).
- `sweepBounds(wall, context?)`: `getWallBounds` with the scene switch applied: full height where Advanced Vision is off in the wall's scene. A provider's `standingBounds` counts here.
- `edgeBounds(edge, context?)`: `{ bottom, top }` of any edge as sweeps use them. A registered edge has its registered bounds (its wall's with the role `other`); a wall's edge has `sweepBounds` of its wall; every other edge is full height.
- `edgeRole(edge)`: `piece`, `lintel`, `light` or `other` for an edge another module registered; null for a wall's edge and every other edge.
- `defaultWallHeight()`: the Default Wall Height setting, 0 when off.
- `wallBoundsUpdate(bottom, top)`: update data for `WallDocument#update` (no limit saved as null).
- `heightsChanged(changes)`: whether a document update sets or removes a height Wall Profile stores.
- `wallConfigSection(root)`: the fieldset Wall Profile adds to a wall's window (`root`: the window's element), or null.
- `setWallBounds(bottom, top, walls?)`: saves the bounds on the given walls of the viewed scene (default: the controlled walls, or every wall).
- `eye(token)`: a Token's or TokenDocument's eye height (elevation plus token height).
- `tokenHeightUpdate(height)`: update data for `TokenDocument#update` that sets a token's own height (0 or null: automatic).
- `sourceBounds(doc)`: `{ bottom, top }` of a token (feet to eye), light or sound (elevation to Range top).
- `sweepSpan(polygon)`: `{ b, t }`, the height span a sweep tests walls against: the span recorded when the sweep was initialised, else the span worked out from its source. Null for a sweep with no source object.
- `blocks(span, bounds)`: whether an edge with these bounds stops a sweep with this span. It does when the span lies within the bounds; a span that is no number is stopped by every edge.

Hooks:
- `wallProfile.defaultWallHeightChanged` (value): Default Wall Height changed. Modules that cache wall heights rebuild them.
- `wallProfile.edgesChanged`: a registered edge was added, moved or removed, or a module called `edgesChanged()`. It fires once a tick, however many edges changed in it. Modules that draw from edges work them out again.

Vision:
- `pushFactor(eye, floor, h)`: k = (eye − floor) / (eye − h), or null.
- `floorAt(context?)`: the ground height behind a wall: `{ source }` for a vision source, `{ level }` for a level, nothing for the viewed level.
- `leanPoint(visionSource, a?, b?)`: where a vision source looks over wall a-b from; with no wall, the eye's one lean point this frame.
- `leanFade(visionSource, a, b)`, `leanSettings()`: the lean's fade at that wall (0..1) and `{ on, inset, range }`.

Edges and walls another module owns:
- `registerEdge(id, { bottom, top, role, wallId? })`: the bounds of an edge the caller makes, kept by edge id (sweeps copy edges; the id survives). `role` is `piece` or `lintel` (both throw shadow strips like walls), `light` (left to its owner) or `other` (an edge its owner handles whole: it throws no strip, `bottom` and `top` are ignored, and `edgeBounds` gives its wall's bounds). `wallId` names the door wall a piece or lintel belongs to. A missing or null `bottom` or `top` is no limit. Registering an id again replaces its bounds; call it again whenever the edge moves.
- `unregisterEdge(id)`: forgets the edge. Wall Profile also forgets every registered edge when the canvas is torn down, so a module registers its edges again for each scene it draws.
- `registerProvider(moduleId, { seesUnder?, shadowsDoor?, countsForLean?, appliesWallChanges?, ownsConfigField?, readsLightEdges?, standingBounds?, groundBehind? })`: the caller's answers about its walls. `seesUnder(wallId)`: the caller looks under this wall itself, so see-under leaves it alone. `shadowsDoor(wallId, visionSource)`: the caller hides this door for this vision source itself, so its pieces and lintels throw no strip for that source. `countsForLean(wallId)`: a wall with no strip of Wall Profile's still pulls the eye's lean point. `appliesWallChanges()`: the caller saves each change in a wall's window itself, so Apply Wall Changes Immediately stands aside. `ownsConfigField(element)`: the caller saves this field of a wall's window itself. Each of these answers is `true` or `false`; all are asked in hot loops, so they must be cheap. A provider that throws is reported once and counts as answering no. Registering again replaces the caller's earlier answers. `standingBounds(wall, bounds, level)`: where a wall really is, `{ bottom, top }`, when it stands on something other than its level's floor (a hill); `bounds` are its own heights, Default Wall Height counted from 0. Sweeps, strips, `sweepBounds` and `edgeBounds` use the answer; `getWallBounds`, the wall's window and the labels keep the wall's own heights. `groundBehind({ o, a, b, eye, height, level })`: how high the ground is where the line of sight from `eye` (a height) at the point `o`, passing the wall `a`-`b` at `height`, comes down to it. For both, null means the caller has no answer and the level's floor counts. When the answers change, call `edgesChanged()` for the strips and `canvas.perception.update({ initializeVision: true, refreshVision: true })` for the sweeps (and the lights, when walls' bounds changed).
- `edgesChanged()`: the caller changed an edge in place with no `registerEdge` call (Slow Doors holds a door's own Edge open while its pieces block). It counts as a registered edge changing.
- `lightEdgesRead()`: whether any provider answers `readsLightEdges()` with true. A module that makes `light` edges asks before it places them; a module that draws light from them (Penumbra) registers the answer.
- Every `registerEdge`, `unregisterEdge`, `edgesChanged` and canvas teardown advances one edge epoch. Each viewer's strips and the outline view are worked out again after it, and the vision is redrawn.

Diagnostics, under `api.debug`:
- `sweepEye(polygon)`, `seeUnder(polygon)`: on a sight polygon.
- `sourceInfo(visionSource)`: a copy of the low walls a token looks over (with their strips' push factors).
- `tokenHidden(visionSource, token, point)`: whether a token at a point is hidden behind a low wall.
- `measureStrips(visionSource, quality?)`: a token's strips worked out fresh, timed (benchmarks).
- `setBypass(on)`: this module off on this client only, nothing saved (benchmarks).

## How it works

Heights: WRAPPERs on `ClockwiseSweepPolygon#initialize` (the sweep's height span: a token's eye, its feet to eye when moving, a light's range) and `#_testEdgeInclusion` (a wall counts only when the span lies within its band), plus the token's source data, door controls and meshes, and `Wall#refresh` for the numbers. Data under `flags["wall-profile"]`, read and written only in `scripts/host/height-flags.js`.

Seeing under: a libWrapper WRAPPER on `ClockwiseSweepPolygon#_identifyEdges` (it always calls through). For a token's sight sweep, each wall kept for that eye whose bottom is above the floor is swapped, in that sweep only, for its line pushed away from the token by k = (eye − floor) / (eye − bottom). The crossings with the sweep's other edges are worked out again on the sweep's own copies of the edges. Nothing is placed in `canvas.edges`, so a sweep that skipped this would show the plain height band, never worse.

Strips: a WRAPPER on `CanvasVisibility#refreshVisibility`. While it runs, `vision.sight` and `vision.light.mask` draw each token's shape minus its strips instead of the whole shape (cut with Foundry's ClipperLib, in slices around the eye; cached per line of sight). Fog commits from those same graphics. Anything unexpected draws the shape as it was. Tokens: a WRAPPER on `DetectionMode#_testLOS` (not registered with Alternative Token Visibility active).

## Tests

`npm test` runs the unit tests in `test/unit/*.test.mjs` with Vitest, Foundry faked in `test/unit/stubs.mjs`. `npx vitest` reruns them on every change. `npm run bench` times the module in plain Node.

`npm run test:e2e` runs `test/e2e` against a headless Foundry v14 through `foundry-test`. It needs a licensed Foundry and the shared test world, built once per machine with `npx foundry-test create-world`. Set `TEST_WORLD` to use another world. CI runs the unit tests only. In Foundry: `macros/test-scene.js` builds a small test scene, `macros/stress-scene.js` one with thousands of walls, and `macros/benchmark.js` times the module on the selected token (read-only).

**Guided test.** Wall Profile ships a test for a GM to walk through, Wall Profile – Heights: **Open test library** in the module's settings lists it. `checks/README.md` says how it is built.

## Releasing

Raise the version in `module.json` and push `main`, then press **Run workflow** on the repository's Release Pipeline page. A version tag such as `2.0.1` starts it too. The workflow checks the version against `module.json`, runs the tests, writes the version and that tag's download URL into `module.json`, and publishes `wall-profile.zip` and `module.json` as a GitHub release. CI runs the tests on every push to `main` and on pull requests.

## Installing

In Foundry VTT (v14), go to **Add-on Modules → Install Module**, paste this into **Manifest URL** and click **Install**:

```
https://github.com/Jarminatorx/wall-profile/releases/latest/download/module.json
```

Wall Profile was called Enhanced Wall Height up to 0.7. Foundry treats it as a new module: install it from the URL above, enable it, and uninstall Enhanced Wall Height. Its settings start from their defaults.

## Licence

MIT. See [LICENSE](LICENSE).
