# Changelog

## Unreleased
- **A token's first height change shows at once.** The first time a token stood up, crouched or changed its Z size, what everyone saw wasn't redrawn: behind a low wall its name could appear without its picture.

## 2.3.1
- **A token seen over a low wall shows whole, exactly as its art is.** While it stood in the dark strip, Foundry's soft vision edge ate into it: thin lines faded or vanished. Gaps in the art, such as eyes, are no longer filled with the floor behind them. The floor around the token stays hidden, as before. A token standing at the strip's edge is no longer cut off there.

## 2.3.0
- **Another module can say where the ground is.** `registerProvider` takes `standingBounds` (where a wall really stands) and `groundBehind` (how high the ground is where a line of sight past a wall comes down). Walls on a hill then throw their shadow on the hill. With no such provider nothing changes, and a wall's saved heights are never touched.
- **The shadow behind a low wall is dark out to its ends while a token leans over the wall.** With the token close to the wall, floor at both ends of the strip showed as seen, though a token standing there was hidden.
- **The height numbers follow a wall when it moves.** They stayed where the wall had been until something else changed.
- Panel kit 4.3.0: Foundry's own numbers in the wall and light windows drag sideways, and its range pickers are the kit's slider and box. A drag on a number box saves once, on release.
- Panel kit 4.2.0: rows and sections that the wall window shows or hides slide open and shut. The window keeps its height and scrolls to reach them.
- Panel kit 4.1.0: the code for the lean and for shadows comes from the panel kit. It looks the same.
- **Reset Test takes the check's answer back**, so a check you reset counts as not done.

## 2.2.0
- **The Heights section folds from its title**, and so do Foundry's own sections in the wall and light windows, whichever modules are on.
- **The wall window edits the wall live.** A height moves its label, sight and light as you type, and saves once you leave the box. Update Wall keeps the changes. The close button and Escape put back what the window opened with. The wall stays on the canvas, so its points can be dragged while the window is open, and a dragged point stays where you left it.
- **Live Wall Points and Apply Wall Changes Immediately are gone from the settings.** Both are always on.
- **Advanced Lighting is always on.** Walls stop every light and sound at its own elevation and Range top. The tick is gone from the light and sound windows, and Advanced Lighting Everywhere is gone from the settings. A world that had the setting off loses one behaviour: its lights no longer follow the eye of the token you control. The GM sees one notice about it. Give those lights a Range top if walls now cut them short.
- **Beside an older Slow Doors (2.2 or earlier) or Penumbra (2.7 or earlier), the window saves as it did before**, because the older module saves it itself. Closing then restores nothing.

## 2.1.0
- **A guided test: Wall Profile – Heights.** Seven checks over three scenes: seeing under a raised wall and over a low one, tokens hidden behind a low wall, and the heights on the walls layer. Open it from **Open test library** in the module's settings.
- **Wall Murals 2.0.0 has a new module id, `wall-murals`, and Wall Profile reads that id alone.** Update the two together. With a Wall Murals before 2.0.0 (`penumbra-wall-murals`), Wall Profile shadows a mural's door itself, and a mural that stops neither movement nor sight no longer counts for the lean.

## 2.0.1
- **The lean stays steady along a run of low walls.** The lean blended each wall's pull toward its nearest point, so a neighbouring wall's end pulled sideways and the far edge of a wall's shadow dipped at each corner. Each wall now pulls straight toward its own line, and the nearest wall alone sets how far the eye leans. Walls on one line give the same lean all along it; walls at an angle blend; walls on opposite sides cancel. The eye never leans past the nearest wall, so the lean shrinks to nothing as a token crosses one. From Enhanced Wall Height 0.6.6 and 0.6.10.
- **Every low wall counts for the lean.** A wall that stops movement or sight and throws no strip of Wall Profile's (glass, a one-way wall seen from behind, a mural with sight None) left a gap in a run of walls, and the lean wavered there. It now counts. A wall that stops neither counts only when a provider or Wall Murals says so, as before. From Enhanced Wall Height 0.6.7.

## 2.0.0
- **Penumbra, Wall Profile and Slow Doors release together as 2.0.0.** Penumbra and Slow Doors read every height and edge change through Wall Profile's new API, so both need Wall Profile 2.0.0, and Slow Doors works with Penumbra from 2.0.0. Update all three together.
- **Selecting a token no longer rebuilds every light.** A change of the controlled token's eye rebuilt each light twice. It now rebuilds, once, only the lights that follow that eye: those with Advanced Lighting off for the world and for themselves. A token whose own height changes rebuilds its own light. The scene's Advanced Vision switch and the world settings still rebuild every light, once.
- **A raised or lowered token's new height counts as soon as it arrives.** Doors and the lights that follow the controlled token's eye kept its old height until the next change, because the eye was read as the slide began.

## 0.9.0
- **Source under `scripts/`.** Every runtime file sits under `scripts/` in the layout Slow Doors and Penumbra share: `core/`, `host/`, `height-model/`, `vision/`, `ui/`, with `wall-profile.js` and `api.js` at the top. `compat/` holds `murals.js` alone until Wall Murals registers as a provider. No behaviour change.
- **Edge markers are no longer read.** An edge's bounds and role come from the registry alone: `edge.slowDoorsPieceBounds`, `edge.heightBounds`, the `slow-doors-` id prefix, the `slowDoors.edgesChanged` hook and Slow Doors' `api.managesWall` are ignored. Slow Doors and Penumbra need the releases that register edges and read them through the API; with an older Slow Doors its door pieces count as plain walls.
- Apply Wall Changes Immediately asks registered providers whether one saves wall changes itself and which fields are its own; it no longer reads Slow Doors' setting or CSS classes.
- `compat/slow-doors.js` and `compat/penumbra.js` are gone. Wall Murals is still asked through `compat/murals.js`.
- **Edge changes are announced.** The `wallProfile.edgesChanged` hook fires once a tick after a registered edge is added, moved or removed. `api.edgesChanged()` is for a module that changes an edge in place. Penumbra listens to it, and Slow Doors' `slowDoors.edgesChanged` hook is gone.
- `registerProvider` takes `readsLightEdges()`, and `api.lightEdgesRead()` gives the answer: Slow Doors places its light-only door edges while a module reads them, and no longer asks whether Penumbra is active.
- `client/wall-profile-adapter.js` is gone, with its place in the release zip. Slow Doors and Penumbra call the API directly.
- The diagnostics (`sweepEye`, `seeUnder`, `sourceInfo`, `tokenHidden`, `setBypass`, `measureStrips`) are under `api.debug` alone; the old names on the API are gone.

## 0.8.0
- **Renamed to Wall Profile** (id `wall-profile`). Foundry installs it as a new module: install it from the new manifest URL and uninstall Enhanced Wall Height. Settings start from their defaults.
- **Its own heights.** Wall top and bottom, Token height, a light's or sound's Range top and Advanced lighting, and the scene's Advanced vision live under `flags["wall-profile"]`. Scenes made for Wall Height load with full-height walls: Wall Height's data is not read. Range top no longer uses Levels' flag.
- **Wall Height is a conflict.** No `globalThis.WallHeight`, no `Token#losHeight`, no settings import, no notice about Wall Height. Modules that read those (Alternative Token Visibility, Wall Murals) no longer see heights.
- **API for other modules.** `game.modules.get("wall-profile").api` adds `getWallBounds`, `wallBoundsUpdate`, `setWallBounds`, `eye`, `tokenHeightUpdate`, `sourceBounds`, `sweepSpan` beside `heightsApply`; `heightsProvider` is gone. Penumbra and Slow Doors read heights through it from their next releases; older ones see full-height walls.
- **Default Wall Height** (world, 0 = off). A wall with no top of its own stops at this height above its bottom, or above its level's floor when it has no bottom, so a token flying above it sees over it. The wall's window, the wheel and the labels still show the wall's own heights. Penumbra's Default Wall Height setting moves here.
- `getWallBounds(wall, context)` gives the bounds sweeps use, Default Wall Height included; `context` (`{ level }` or `{ poly }`) names the floor a bottomless wall counts from. `defaultWallHeight()` reads the setting; the `wallProfile.defaultWallHeightChanged` hook fires when it changes.
- **Edge-bounds contract.** A module that makes edges registers their bounds with `registerEdge(id, { bottom, top, role, wallId })` and removes them with `unregisterEdge(id)`; `registerProvider(moduleId, { seesUnder, shadowsDoor, countsForLean, appliesWallChanges, ownsConfigField })` gives its answers about its walls and its part of a wall's window. The role `other` marks an edge its owner handles whole. Wall Profile asks the registry first, then Slow Doors' edge markers and the `managesWall`, `coversDoorSight` and `castsEyeShadow` calls, so current Slow Doors, Penumbra and Wall Murals work unchanged.
- `edgeBounds(edge, context)` gives the bounds of any edge and `edgeRole(edge)` its role; `sweepBounds(wall, context)` is `getWallBounds` with the scene switch applied; `blocks(span, bounds)` is the inclusion rule; `heightsChanged(changes)` and `wallConfigSection(root)` replace the flag paths clients worked out themselves. `sweepSpan(polygon)` works the span out when the sweep recorded none, and returns a copy.
- `client/wall-profile-adapter.js`: one file for Slow Doors and Penumbra to vendor unchanged.
- Diagnostics move under `api.debug` (`sweepEye`, `seeUnder`, `sourceInfo`, `tokenHidden`, `setBypass`, `measureStrips`); the old names stay for one release. `sourceInfo` no longer carries `doors`, `doorIds` and `covered`.
- Game Settings shows this module's settings in Foundry's default layout; the panel kit's compact rows are gone.
- The height label on the wall window's preview copy (Live Wall Points off) no longer turns upside down for walls drawn right to left.
- A failure is reported in the console once, with what Wall Profile does instead, whether or not Debug Logging is on. Before, most showed only with Debug Logging on, and some were dropped. A failing call into Wall Murals or Slow Doors is reported the same way.
- Releases are built from `rune-goblin/wall-profile` by a tag workflow.
- `npm run test:e2e` runs a smoke test against a headless Foundry through the `foundry-test` package.
- The unit tests run on Vitest, one named test per check.

## 0.7.0
- **Wall Height no longer needed.** Wall Height stopped at Foundry 13 and is no longer supported. Enhanced Wall Height now gives walls and tokens their heights itself: Wall top and bottom in the wall's window, Token height in the token's, Advanced lighting and Range top in a light's or sound's, Advanced vision in the scene's, the numbers along walls on the walls layer, door controls only around the controlled token's eye. It reads and writes Wall Height's data (`flags["wall-height"]`) and installs `globalThis.WallHeight` with the same calls, so existing scenes and modules written for Wall Height carry on.
- New world settings, carried across once from Wall Height's: Show Wall Heights, Automatic Token Height, Default Token Height, Token Height Multiplier, Advanced Lighting Everywhere.
- With Wall Height still active, its heights are used and the GM is told to disable it.
- Two changes from Wall Height's behaviour. With Advanced Lighting Everywhere off and no token controlled, a light or sound uses its own range, so walls with a height stop it (Wall Height let it through them). An animated door's art is hidden only when the door lies outside the controlled token's height; elsewhere Foundry draws it, dimmed under fog (Wall Height hid it whenever the door control was out of sight).
- libWrapper is now required. If this Foundry version lacks what the heights need, the GM is told so and walls have no heights.
- `api.heightsProvider()`: who gives walls their heights.
- Slow Doors and Penumbra need their `compat/wall-height.js` to accept Enhanced Wall Height 0.7 as a height provider; without that they ignore the heights once Wall Height is gone.

## 0.6.5
- One lean point per eye. 0.6.0 leaned toward each low wall separately, so two walls meeting at a corner were seen from two different points and their shadows overlapped at the corner (found by Wall Murals next to a plain wall). Now each token's eye leans to one point per frame, blended from the lean toward each low wall in range (nearer walls count more), and every wall is seen from it. Walls on opposite sides pull against each other.
- Mural walls that cast Murals' eye shadow count toward that point, if Murals has `api.castsEyeShadow(wallId)`.
- `api.leanPoint(visionSource)` with no wall gives that point; with a wall it still gives the per-wall point.

## 0.6.4
- `api.leanFade(visionSource, a, b)`: how much of the lean that source has at wall a-b, 0..1 (1 at the wall, 0 at Lean Range and beyond or with Lean off; smoothstep between). `api.leanSettings()`: `{ on, inset, range }` in scene units. For Wall Murals, so its eye size fades exactly as EWH's lean does. Nothing else changed.

## 0.6.3
- **Seen tokens keep their faces.** A token seen over a wall while its centre sits in a shadow strip is revealed by its art's alpha, which Foundry's vision blur then softens; see-through spots inside the art (eyes, gaps in armour) became dark holes. Each token image now gets, once, a copy with its small enclosed holes filled: a see-through spot counts only if it can't reach the image's edge through other see-through pixels, and only up to 3% of the image (a ring's middle stays open). Nothing outside the art's outline changes, so no outline or halo around a token standing in shadow. Video art and images the browser won't let EWH read are revealed as before.
- **Wall numbers on any layer.** Wall Height redraws a wall's top / bottom numbers only while the walls layer is active, so a height changed from an open wall window on the tokens layer left the old numbers showing (the shadows did change). EWH now redraws them after a height change on any layer.

## 0.6.2
- **Speed:** 0.6.1 slowed token movement (about 30 fps moving, against 42 on 0.6.0). Each token's eye height now finds Wall Height's own calculation once instead of on every read, and every setting is read once and kept until a setting changes (the lean fade read two settings per low wall per frame). No change in what anything looks like.

## 0.6.1
- **Lean fades with distance.** Lean Range (world, 20 ft by default): the lean is full at the wall and none at this distance, easing in between (smoothstep), so a token far from a low wall sees its strip as it did before Lean. 0: no fade.
- **Eye Height From Token Depth** (world, on by default). A token's eye (`Token#losHeight`) follows its Z size instead of its X / Y size: elevation + Wall Height's 0.89 × grid distance × Z × scale, so Z 2 is just under 10 ft and Z 0.5 about 2.2 ft. Only while Wall Height's automatic token height is on and the token has no Token Height of its own; with Wall Height's fixed height, Z multiplies it. Wall Height's `losHeight` is a fixed property on Token's prototype, so each token gets its own `losHeight` that answers this way: Slow Doors, Penumbra and Wall Murals, which read `losHeight`, follow with no change.

## 0.6.0
- **Lean Over Low Walls** (world setting, on by default). For each wall below a token's eye, its shadow strip and the token-hiding test are worked out from the point of the token's square nearest that wall, not from its centre: the token leans over, so the shadow behind a low wall shrinks as it steps up to it, and the long wedges along a wall beside the token mostly go. Each wall gets its own lean. **Lean Inset** (world, 0.5 ft by default): how far short of the edge it leans, so a token right at a wall keeps a small wedge of shadow (0 = to the edge; negative = past it). Seeing under raised walls and Foundry's own line of sight still use the centre.
- Panel kit 1.6.5: Game Settings rows laid out by the kit, one description line under each title, spacing steady after a click. Nothing changed in Enhanced Wall Height's code; every setting already has a `.Short` line.
- `api.leanPoint(visionSource, a, b)`: where that source looks over segment a-b from (its centre with Lean off), for Wall Murals' eye shadow.

## 0.5.2
- **Wall Murals' doors:** while Penumbra Wall Murals draws its 3D eye shadow for a Slow Doors door and a vision source (`api.coversDoorSight(wallId, source)`), that door's pieces and lintels throw no strips and hide no tokens for that source. Murals already hides behind them, so they were hidden twice (lintels blending into the shadow at rest, flicker and shredding while moving). Other viewers, and the door once murals stops covering it, get strips as before. The door's wall id comes from `slowDoorsPieceBounds.wallId` if Slow Doors writes one, else from the piece's id.
- **`api.floorAt(context)`:** the ground behind a wall, by the same rule as Enhanced Wall Height's own: `floorAt({ source })` for a vision source (the level its sight is on), `floorAt({ level })`, or `floorAt()` for the viewed level. Heightmaps' terrain will answer through it later.

## 0.5.1
- Panel kit 1.6: the kit is now part of the module (`kit/`, prefix `ewh`, `panel.js`). Enhanced Wall Height's Game Settings rows are compact lines, each description behind a (?), with a short description after the title. Enhanced Wall Height adds no section of its own to the wall window (it has no per-wall settings), so it runs none of the kit's window helpers there.
- Apply Wall Changes Immediately: a typed box (a Proximity distance, a height) or a dragged slider is saved once typing or dragging pauses, not only when the box loses focus. An emptied or half-typed number waits until you leave the box.

## 0.5.0
- **Proximity walls.** Proximity and Reverse Proximity sight walls now follow the same rules as Normal walls wherever Foundry says they block the token looking (its own threshold test, external radius included): seen under when raised, a shadow strip behind when low, tokens hidden behind them. Where they let the token see through, nothing changes. Before, they were skipped, so a raised Proximity wall blocked right at the wall and a low one threw no strip. Slow Doors' pieces of a Proximity door follow the same rule. Limited (glass) walls are still Wall Height's.
- **Wall heights from the canvas** (client setting Scroll Wall Heights, on by default). On the walls layer, hover a wall: Shift + wheel changes its Wall Top, Alt (Option) + wheel its Wall Bottom, one unit a notch. With several walls selected, hovering one changes them all. The numbers on the wall follow at once; one save when the wheel stops. A top with no limit starts 10 above the bottom (or floor); a bottom with no limit starts at the floor and goes back to no limit when scrolled below it. Ctrl / Cmd + wheel (pinch zoom) is left to Foundry.
- **Show Height Outlines: Every token** (GM). The setting is now Off / My tokens / Every token. Every token outlines all tokens with sight, so a GM can check what each player sees; vision for tokens not seeing for the GM is worked out just for this view (never added to the canvas) and kept until the token, a wall or a door moves. Other tokens' outlines are fainter. Saved on/off from before reads as My tokens / Off.
- **Debug tools trimmed.** The draw trace (0.4.4–0.4.5) and freeze-frame (0.4.7: macro and API `freezeOnChange`, `unfreeze`, `isFrozen`, `isArmed`) are gone, now the Slow Doors door pop is solved. Debug Logging writes one line per change for a controlled token: the walls pushed and the strips, only what changed.
- Floors: written down as the shared rule with Slow Doors (the sweep's own level's base, else the viewed level's, else 0). No change in behaviour.

## 0.4.11
- **Live Wall Points actually works now.** 0.4.9 and 0.4.10 tried to switch off the window's preview copy through the window's options, which Foundry 14 freezes, so the copy was still drawn and the real wall stayed hidden. A drag on it went to the walls layer instead (seen with the drag probe). The wall's window now gets core's own no-copy result directly (a libWrapper MIXED on `_createPreview`, only for walls with the setting on), so the real wall stays on the canvas and its points can be dragged.
- If no wall window preview is found to replace, the console says so at startup.

## 0.4.10
- **Apply Wall Changes Immediately** (client setting, on by default), for every wall: each change in a wall's configuration window (heights, restrictions, door state, coordinates and so on) is saved as soon as it's made, instead of waiting for Update Wall. The same as Slow Doors' setting of that name, for worlds without Slow Doors. While Slow Doors' own is on, this one stands aside, so nothing is saved twice. Together with Live Wall Points, changes show on the canvas as you make them, and a dragged point never loses an unsaved change in the window.
- Coordinates typed into the window are saved as the whole set of points.

## 0.4.9
- **Live Wall Points** (client setting, on by default). With a wall's configuration window open, the wall stays on the canvas: drag its points without closing the window, and Wall Height's top / bottom numbers stay on it. Foundry 14 normally hides the wall behind a copy that takes no mouse input and has no numbers. Changes in the window now show once saved (Update Wall, or at once with Slow Doors' Apply Wall Changes Immediately). Foundry redraws the window when the wall changes, so after a drag its coordinates show the new points.
- With Live Wall Points off, Foundry's copy now carries Wall Height's numbers, following the height sliders as they move.

## 0.4.8
- **Slow Doors looks under its own door walls.** Door walls Slow Doors reports through `slowDoors.api.managesWall(wallId)` are left out of see-under, so a door wall is never pushed twice and the closed, moving and open door all use Slow Doors' own look-down (the same with or without this module). Strips behind those walls, their lintels and pieces, and token hiding still apply.
- Needs a Slow Doors with `managesWall`. With an older Slow Doors nothing changes: see-under still pushes closed door walls as in 0.4.7.

## 0.4.7
- **Freeze-frame** (`macros/freeze-frame.js`, debugging): armed, it stops the canvas right after the frame where a controlled token's pushed walls or strips switch (a Slow Doors door flipping between its real wall and its lintels), so that exact frame can be screenshotted; run it again to continue. `AFTER` in the macro stops that many frames later. API: `freezeOnChange(after)`, `unfreeze()`.
- The 0.4.5 draw trace showed what EWH draws doesn't move on those frames (all seven lines across the door stop at the same place before and after); the freeze-frame is to see what does.

## 0.4.6
- The console shows `enhanced-wall-height | v<version> loaded` at startup (always, not only with Debug Logging), to check which build is running.

## 0.4.5
- **Draw trace across the whole door.** One line per vision redraw: for seven lines of sight spread from one end of the last moved door to the other, where the line of sight stops and where the drawn vision stops past the door (multiples of that line's distance to the door). 0.4.4 looked along the middle line only.

## 0.4.4
- **Draw trace** (Debug Logging on, after a Slow Doors door has moved once): on every vision redraw, for each controlled token, what was actually drawn along the line from its eye to that door, as multiples of the door's distance. The line of sight, then the sight and light polygons, each marked [cut] (strips taken out) or [as is] (drawn whole), with the stretches that show. Made to catch a one-frame pop that the strip trace (0.4.3) shows nothing for.

## 0.4.3
- **Readable debug trace.** With Debug Logging on, each time a controlled token's line of sight or a door changes, two lines: the walls see-under pushed in the line of sight actually drawn, and the strips worked out for it. Each lists only what was added (+), removed (-) or changed (~) since the last frame logged, with each strip's band, floor, k and where it starts, so the frames around a door click fit on a few lines (0.4.2 listed every strip, ~180 on Jarminator's test map).

## 0.4.2
- **One eye per line of sight.** A raised wall with the eye inside its band (seeing under it) and a strip (looking over a lintel) used to take the eye from two places: the see-under push used the eye Wall Height swept that line of sight with, the strips the token's live `losHeight`. The see-under step now records its eye on the polygon and strips use it, so on the frame a Slow Doors door flips (the real wall's push handing over to the lower lintel's strip) both sides start at exactly the same place. Suspected cause of the one-frame pop at the lower lintel (Slow Doors 1.47.8 test door: wall 8-108, door 11.5-19.5, eye about 20): a 1 ft difference between the two eyes moves that edge about 6% of the distance, as seen.
- **Frame-by-frame trace** with Debug Logging on, for the tokens you control: each see-under push (wall, bottom, floor, k), each strip set worked out (eye and where it came from, losHeight, every strip's band, floor and k), and each `slowDoors.edgesChanged`, all stamped with the frame time.

## 0.4.1
- **The wall above a moving or open door keeps its strip.** While a Slow Doors door moves or stands open, Slow Doors holds the real wall edge open and carries the wall above the doorway (and below a raised one) as lintel edges. Those were skipped, so the strip vanished as the door started to open and popped back when it shut. Lintels (`slow-doors-<wallId>-lintel<N>`, `slowDoorsPieceBounds.lintel`) now throw strips like walls with their own bands: from above, the floor shows through the doorway, then the lintel's strip ends exactly where the closed wall's did.
- Slow Doors pieces and lintels raised above the eye count in the token test like raised walls (a token wholly behind one is hidden).
- An eye inside a lintel's or piece's band gets no strip: Slow Doors includes the edge in the sweep and it blocks.

## 0.4.0
- **Slow Doors' door pieces throw shadow strips like walls.** An open Swing leaf (say 8 ft) no longer vanishes for a token at 10 ft while an 8 ft wall beside it shows its strip. Pieces are Slow Doors edges (`slow-doors-` ids) carrying `slowDoorsPieceBounds = { bottom, top }`; their band comes from the edge (no wall behind them). A strip only for an eye above the piece's top; a raised Door Bottom shows the floor under the piece first, as for a raised wall. Pieces also hide a short token wholly behind them, like walls.
- Still Slow Doors' own: lintels (`lintel: true`, its look-down), reveal funnels, light-only copies, and see-under / sight inclusion for pieces.
- While a door moves, Slow Doors fires `slowDoors.edgesChanged` each frame: strips are worked out again for the leaf where it is now.

## 0.3.3
- **Roofs removed.** Nothing about Regions is read any more (0.3.1-0.3.2 read core's Define Surface surfaces; 0.3.0 had its own Roof behaviour). A roof is a Tile at the roof's elevation, as Foundry already does it.
- **A token seen over a wall shows by its own art.** Its silhouette (the art's alpha) is revealed above the strip's fog: no square, no oval, and the floor around it stays hidden. Never explored. A token with no art shows nothing extra.
- **One-way walls:** a low one-way wall throws no strip, and hides no token, from the side it lets sight through (core's own rule).
- **Benchmark and stress macros** (`macros/benchmark.js`, `macros/stress-scene.js`): time the sight sweep with and without the module, the strips at each quality, token visibility and a vision redraw, on your own scene and computer; and build a scene with thousands of walls of every kind.
- API: `setBypass(on)` (this client only, for benchmarks) and `measureStrips(source, quality)`.

## 0.3.2
- **Tokens hidden behind a raised wall from below.** A token on the ground looking at a 10-20 ft partition saw a token floating at 13 ft just behind it: Wall Height lets sight pass under the partition, but the floater's whole height (13-19 ft) is behind it. The token test now uses one 3D rule for every wall, below, above or around the eye: hidden when the lines of sight past the wall's bottom and top both miss it. Seen under or over it as before.
- **Roofs hide the room below.** From an eye above a sight surface, the area under it is hidden too, not only the floor beyond (Foundry doesn't hide it on the same level).
- **A token seen over a wall shows whole.** Its full square is revealed above the fog instead of an ellipse that clipped its corners. All or nothing.

## 0.3.1
- **Roofs come from Foundry's own surfaces.** The Roof behaviour from 0.3.0 is gone. Any Region with core's **Define Surface** behaviour that restricts sight is a roof at its surface's elevation (Scene#getSurfaces). From an eye above it, the floor just beyond it that it shadows is hidden, as behind a wall that tall. What's under the surface, and tokens behind or under it, are left to core, which already handles them. A level's own floor surface isn't a roof.
- **Quality** (client setting): High (default), Medium, Low. Every level redoes strips at the same moments, so nothing lags or steps; Medium and Low draw them coarser (the vision shape simplified to 1.5 or 4 px, strips thinner than 2 or 4 px left out), which roughly halves the work in typical views. What a player can make out doesn't change.
- Test scene macro: no Region (add Define Surface over the house by hand to try roofs).

## 0.3.0
- **Floors on levels.** The floor a line of sight comes down to is the scene level's base elevation (it was always 0), for seeing under raised walls and for shadow strips.
- **Roofs over Regions.** Give a Region the new **Roof** behaviour. From an eye above the roof (the Region's top, or the behaviour's Roof Height), nothing under it shows, and neither does the floor just beyond it that the roof hides: a flier sees the roof, not the room or the garden behind the house. Tokens under the roof are hidden from above; a token standing on it isn't. From below the roof nothing changes. Roofs follow the Region's levels.
- **A token seen over a wall is drawn above the fog.** A 15 ft flier over a 3 ft wall stood in the hidden strip and was drawn dimmed under the fog. Now its footprint (an ellipse just inside the token) shows, never recorded as explored. Tokens are still either fully seen or fully hidden.
- **Show Height Outlines** (client setting): for the tokens you control, the shadow strips (orange), the roofed areas they look down on (purple) and the walls they see under, at the line their view reaches (cyan).
- **Smoother with many low walls.** Strips that start further away than the vision reaches in their direction are skipped before cutting (they're behind other walls): less work while tokens move, same picture.
- Alternative Token Visibility is no longer listed as recommended (still respected if active).
- Test scene macro: the house gets a roof.

## 0.2.1
- **Where two shadow strips overlap, the overlap is hidden too.** In 0.2.0 it showed as seen in some places: where a house's walls meet at a corner, and where the raised partition's strip crossed the side wall's. The strips were subtracted with Clipper's non-zero rule, and two strips going opposite ways round cancelled each other. They're now all turned the same way first.

## 0.2.0
- **Shadow strips behind walls lower than the eye.** Looking over a low wall, the floor just behind it is hidden, out to where the line of sight over its top comes down to the floor: (eye − floor) / (eye − top) times the wall's distance. A 6 ft eye over a 3 ft wall loses the floor out to twice the wall's distance; from 50 ft up it's a thin band. Over a raised wall (a partition 10–20 ft, seen from above), the floor shows under it first, then the hidden band.
  - Cut out of each token's vision as it's drawn, so a strip looks like Foundry's fog (dimmed if explored, dark if not) and isn't explored. Another token that sees that floor still sees it.
  - Lines of sight aren't changed for this (Foundry's polygon can't hold a hidden band with floor seen beyond it).
- **Tokens in a strip are hidden** unless their top (Wall Height's token height) rises above the line of sight over the wall. Left to Alternative Token Visibility when it's active.
- Speed: a view with a few dozen low walls costs a few ms each time a token's line of sight changes; hundreds of low walls in one unlimited view, 15–30 ms (test/bench.mjs).

## 0.1.0
- **Seeing under raised walls.** A token whose eye is inside a raised wall's height band sees the floor beyond under it, out to where its line of sight meets the floor (the wall's line pushed away by (eye − floor) / (eye − bottom), per token). Only where Wall Height applies heights (active, scene Advanced Vision on); otherwise vision is untouched.
- Leaves Slow Doors', Penumbra's and Heightmaps' own edges alone, and limited and proximity walls.
- One world setting to turn it off; a client Debug Logging setting.
- Hook points checked against Foundry 14.367 (probe): every sight sweep goes through `_identifyEdges`; the sweep holds copies of edges, so their crossings are reworked on the copies only.
- Test scene macro (`macros/test-scene.js`).
