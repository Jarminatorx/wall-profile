# Plan: Wall Profile — clean break from Wall Height, and audit fixes

Written 2026-12-16 against `0936c17` (0.7.0, unreleased; 0.6.4 is the only published release). Finding ids (M1, m2, …) refer to `docs/audits/2026-12-16-c2-audit.md`.

## Decisions
- The module becomes **Wall Profile**, id `wall-profile`. The id is permanent once 0.8.0 ships, because Foundry requires the flag scope to equal the module id.
- Clean break: heights live only in `flags["wall-profile"]`. Scenes made for Wall Height load with full-height walls; no migration ships.
- `wall-height` is declared a conflict. No `globalThis.WallHeight`, no `Token#losHeight`, no module-id or version checks for Wall Height.
- Penumbra and Slow Doors read heights only through `game.modules.get("wall-profile").api`, and list `wall-profile` under `recommends`. A hard `requires` would force every user of those modules to install Wall Profile, and upstream would likely refuse it; without Wall Profile their walls count as full height, as today without Wall Height.
- The API covers what the forks use today: `getWallBounds` (20 calls), `token.losHeight` (20 reads), `boundsData` (Slow Doors), `getSourceElevationBounds` (Penumbra).
- The uncommitted `ewhHeights()` edits in the Penumbra and Slow Doors working trees are discarded, not committed.
- The panel kit leaves this module. Foundry's default Game Settings layout replaces it.
- File names: `height-flags.js` holds the flag accessors; `heights.js` becomes `sight-wrappers.js`.

## Step 1: Local audit fixes (one commit, no behaviour change)
- M4: preview label uses `uprightAngle`, so no label turns upside down.
- m2, m3, m4, m6: move the misplaced comment, remove dead assignments, use `game.i18n.format`, share one `rootOf`.
- Nits: unused import, `key: level`, `doorVisible` as WRAPPER, `onChange` moved into the `SETTINGS` table.
- Remove the shim for old `outlines` values and its two test checks.
- Remove the panel kit: `kit/`, `panel.js`, both kit calls and the `renderSettingsConfig` hook.
- Delete the 16 `.Short` strings and the kit check in `test/init.test.mjs:17`; the CHANGELOG notes Foundry's default settings layout.

## Step 2: Rename to Wall Profile (`wall-profile`)
- `module.json`: `id`, `title`, `url`, `manifest`, `download`; rename the GitHub repo (old links redirect).
- `MODULE_ID`, the entry file, the `ENHANCEDWALLHEIGHT.*` i18n prefix, and the `ewh` markers and prefixes.
- Macros, tests, README; a 0.6.4 user installs it as a new package, and their settings start from defaults.

## Step 3: Own flag scope in `height-flags.js`
- Holds every key under `flags["wall-profile"]` for Wall, Token, AmbientLight, AmbientSound and Scene.
- Accessors: `wallBounds`, `wallBoundsUpdate`, `tokenHeight`, `lightRangeTop`, `advancedLighting`, `heightsOn`.
- Exports the key constants that `height-config.js` uses for form field names.
- Replaces `wall-bounds.js` and the flag reads in four other files (M1, M2).

## Step 4: Remove the Wall Height contract
- `module.json`: declare `wall-height` as a conflict; libWrapper stays required.
- Delete `compat/wall-height.js`, `token-height.js` adoption, `makeApi`, `globalThis.WallHeight` and the settings import.
- Replace `Token.prototype.losHeight` with one `eye(token)` that covers flat and Z-size tokens (M3).
- Keep sweep spans in a `WeakMap` instead of `object.b` / `object.t`.
- Remove the libWrapper-missing paths and the `WallHeightRedundant` / `NoHeights` warnings.
- Rename `heights.js` to `sight-wrappers.js`; rename the label to a Wall Profile name.

## Step 5: Public API
- `module.api` adds `getWallBounds`, `setWallBounds`, `eye`, `sourceBounds`, `heightsApply`.
- Document the API in the README as the contract for Penumbra and Slow Doors.

## Step 6: Structure
- M5: register settings from one table and wrappers through one `wrap()`; build the API in its own function.
- m1: give `sourceInfo` one classifier for door pieces and walls.
- m5: replace the perception refresh variants with one helper.
- M6: complete `test/stubs.mjs`, then remove guards for the Foundry surface.

## Step 7: Release 0.8.0
- Release together with the fork branches: Penumbra and Slow Doors lose heights until they switch to the API.
- CHANGELOG states that scenes made for Wall Height load with full-height walls.
- Throwaway macro, not shipped, copies `flags["wall-height"]` in your test worlds.
- Remove version-history comments; that history lives in the CHANGELOG.

## Step 8: Fork PRs
- Penumbra and Slow Doors: delete `wall-bounds.js` and `compat/wall-height.js`; drop the pending `ewhHeights()` edits.
- Recommend `wall-profile` in place of `wall-height`; read `api` when a feature runs.
- Replace `token.losHeight` and `WallHeight.*` calls with the Wall Profile API.

## Out of scope
- Panel kit for Penumbra and Slow Doors: whether anything in it needs sharing, and if so as a library module or a bundled npm package (possibly a Svelte rewrite), belongs to its own plan.
- The fork copies stay at kit 1.10.1 until that plan lands.
