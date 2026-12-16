// Wall Profile — wall and token heights, and vision that respects them the
// way real walls do. Heights apply only where the scene's Advanced Vision
// is on; otherwise Foundry's own behaviour, untouched.
//
// 0.1: (1) seeing under raised walls (see-under.js).
// 0.2: (2) shadow strips behind walls lower than the eye (shadow-strips.js).
// 0.4.9: the wall's window keeps the wall live (wall-config.js).
// 0.3: floors at the scene level's base,
//      tokens seen over a wall drawn above the fog, the outline view (overlay.js).

import { MODULE_ID, log, startSettingsCache } from "./const.js";
import { wrap } from "./compat/lib-wrapper.js";
import { registerSettings } from "./settings.js";
import * as atv from "./compat/tokenvisibility.js";
import * as slowDoors from "./compat/slow-doors.js";
import { identifyEdgesWrapper } from "./see-under.js";
import { refreshVisibilityWrapper, testLOSWrapper, clearSilhouettes, doorsMoved } from "./shadow-strips.js";
import { installOverlay, drawOverlay } from "./overlay.js";
import { createPreviewWrapper, labelPreview, watchChanges } from "./wall-config.js";
import { installWallScroll } from "./wall-scroll.js";
import { installHeights, refreshPerception, refreshWalls } from "./sight-wrappers.js";
import { installHeightConfig, rootOf } from "./height-config.js";
import { makeApi } from "./api.js";

const REFRESHERS = {
  redraw: () => refreshPerception("redraw"),
  sight: () => refreshPerception("sight"),
  all: () => refreshPerception("all"),
  walls: () => refreshWalls(),
  overlay: () => drawOverlay()
};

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
  registerSettings(REFRESHERS);
  startSettingsCache();
  if (installHeights()) installHeightConfig();
  installOverlay();
  installWallScroll();
  const livePoints = wrapWallPreview();
  const seeUnder = wrap("foundry.canvas.geometry.ClockwiseSweepPolygon.prototype._identifyEdges", identifyEdgesWrapper, "WRAPPER", { perf_mode: "FAST" });
  const strips = wrap("foundry.canvas.groups.CanvasVisibility.prototype.refreshVisibility", refreshVisibilityWrapper, "WRAPPER", { perf_mode: "FAST" });
  // Alternative Token Visibility decides which tokens are seen when active.
  const tokenHiding = !atv.isActive() && wrap("foundry.canvas.perception.DetectionMode.prototype._testLOS", testLOSWrapper, "WRAPPER", { perf_mode: "FAST" });
  game.modules.get(MODULE_ID).api = makeApi();
  log(`init complete, see-under ${seeUnder ? "on" : "off"}, strips ${strips ? "on" : "off"}, live wall points ${livePoints ? "on" : "off"}, token hiding ${tokenHiding ? "on" : atv.isActive() ? "left to Alternative Token Visibility" : "off"}`);
});

Hooks.on("canvasTearDown", () => clearSilhouettes());

// Apply Wall Changes Immediately (wall-config.js).
Hooks.on("renderWallConfig", (app, html) => {
  try { watchChanges(app, rootOf(app, html)); } catch (err) { log(`apply immediately: ${err?.message ?? err}`); }
});

// The height label on the copy of a wall its window draws (Live Wall Points off).
Hooks.on("refreshWall", wall => {
  try { labelPreview(wall); } catch (err) { log(`wall label: ${err?.message ?? err}`); }
});

// A Slow Doors door moved (once per door per frame while it swings, once
// when it stops): its piece edges are new, so every viewer's strips are
// worked out again. refreshVision redraws the vision with them; it is
// coalesced with the refresh Slow Doors itself asks for that frame.
slowDoors.onEdgesChanged(() => {
  doorsMoved();
  refreshPerception("redraw");
});
