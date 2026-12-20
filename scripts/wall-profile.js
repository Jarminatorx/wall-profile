// Wall Profile — wall and token heights, and vision that respects them the
// way real walls do. Heights apply only where the scene's Advanced Vision
// is on; otherwise Foundry's own behaviour, untouched.

import { MODULE_ID } from "./host/const.js";
import { startSettingsCache, registerSettings } from "./host/settings.js";
import { log, errorOnce } from "./host/log.js";
import { wrap } from "./host/lib-wrapper.js";
import { install, tearDown } from "./host/parts.js";
import { advanceEdgeEpoch } from "./host/edge-epoch.js";
import { missingSurface } from "./host/surface.js";
import * as atv from "./vision/tokenvisibility.js";
import { seeUnderSweep } from "./vision/see-under.js";
import { strips, tokenHiding } from "./vision/shadow-strips.js";
import { onEdgesChanged, clearEdges } from "./height-model/registry.js";
import { outlines, drawOverlay } from "./ui/overlay.js";
import { createPreviewWrapper, labelPreview, watchChanges } from "./ui/wall-config.js";
import { wallScroll } from "./ui/wall-scroll.js";
import { heights, refreshPerception, refreshWalls } from "./vision/sight-wrappers.js";
import { heightConfig, rootOf } from "./ui/height-config.js";
import { makeApi } from "./api.js";

const REFRESHERS = {
  redraw: () => refreshPerception("redraw"),
  sight: () => refreshPerception("sight"),
  all: () => refreshPerception("all"),
  walls: () => refreshWalls(),
  overlay: () => drawOverlay()
};

const wallWindow = {
  hooks: [
    // Apply Wall Changes Immediately (wall-config.js).
    ["renderWallConfig", (app, html) => {
      try { watchChanges(app, rootOf(app, html)); } catch (err) { errorOnce("wall-config.applyImmediately", "Apply Wall Changes Immediately failed; changes save with the window", err); }
    }],
    // The height label on the copy of a wall its window draws (Live Wall Points off).
    ["refreshWall", wall => {
      try { labelPreview(wall); } catch (err) { errorOnce("wall-label.preview", "the wall window's preview label failed; the preview shows no heights", err); }
    }]
  ]
};

const PARTS = [wallWindow, heights, heightConfig, outlines, wallScroll, seeUnderSweep, strips];

// The wall window's preview: where V14 keeps it, the registered sheet's own last.
function wrapWallPreview() {
  const sheetKey = Object.keys(CONFIG.Wall.sheetClasses.base ?? {})[0];
  const candidates = [
    ["foundry.applications.sheets.WallConfig.prototype._createPreview", () => foundry.applications.sheets.WallConfig?.prototype._createPreview],
    ["foundry.applications.sheets.PlaceableConfig.prototype._createPreview", () => foundry.applications.sheets.PlaceableConfig?.prototype._createPreview],
    [`CONFIG.Wall.sheetClasses.base["${sheetKey}"].cls.prototype._createPreview`, () => sheetKey && CONFIG.Wall.sheetClasses.base[sheetKey]?.cls?.prototype._createPreview]
  ];
  for (const [target, find] of candidates) {
    if (typeof find() === "function" && wrap(target, createPreviewWrapper, "MIXED")) return true;
  }
  console.warn(`${MODULE_ID} | Live Wall Points unavailable: no wall window preview to replace in this Foundry version.`);
  return false;
}

Hooks.once("init", () => {
  // Always shown (not only with Debug Logging), to check which build is loaded.
  console.log(`${MODULE_ID} | v${game.modules.get(MODULE_ID)?.version ?? "?"} loaded`);
  const missing = missingSurface();
  if (missing.length) console.error(`${MODULE_ID} | this Foundry lacks ${missing.join(", ")}; sight and outlines will fail where they use it`);
  registerSettings(REFRESHERS);
  startSettingsCache();
  const on = new Map(PARTS.map(part => [part, install(part)]));
  const livePoints = wrapWallPreview();
  // Alternative Token Visibility decides which tokens are seen when active.
  const hiding = !atv.isActive() && install(tokenHiding);
  game.modules.get(MODULE_ID).api = makeApi();
  log(`init complete, see-under ${on.get(seeUnderSweep) ? "on" : "off"}, strips ${on.get(strips) ? "on" : "off"}, live wall points ${livePoints ? "on" : "off"}, token hiding ${hiding ? "on" : atv.isActive() ? "left to Alternative Token Visibility" : "off"}`);
});

Hooks.on("canvasTearDown", () => {
  clearEdges();
  tearDown(PARTS);
});

// Foundry redraws for a wall change itself, so the epoch advances and no listener is told.
for (const hook of ["createWall", "updateWall", "deleteWall", "updateScene"]) Hooks.on(hook, advanceEdgeEpoch);

// A registered edge changed (once per door piece per frame while a door
// swings): every viewer's strips are worked out again. refreshVision redraws
// the vision with them; it is coalesced with the refresh the edge's owner asks
// for that frame.
onEdgesChanged(() => refreshPerception("redraw"));
