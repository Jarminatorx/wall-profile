// Wall Profile — wall and token heights, and vision that respects them the
// way real walls do. Heights apply only where the scene's Advanced Vision
// is on; otherwise Foundry's own behaviour, untouched.

import { MODULE_ID } from "./host/const.js";
import { startSettingsCache, registerSettings } from "./host/settings.js";
import { log, errorOnce } from "./host/log.js";
import { wrap } from "./host/lib-wrapper.js";
import { missingSurface } from "./host/surface.js";
import * as atv from "./vision/tokenvisibility.js";
import { identifyEdgesWrapper } from "./vision/see-under.js";
import { refreshVisibilityWrapper, testLOSWrapper, clearSilhouettes } from "./vision/shadow-strips.js";
import { onEdgesChanged, clearEdges } from "./height-model/registry.js";
import { installOverlay, drawOverlay } from "./ui/overlay.js";
import { createPreviewWrapper, labelPreview, watchChanges } from "./ui/wall-config.js";
import { installWallScroll } from "./ui/wall-scroll.js";
import { installHeights, refreshPerception, refreshWalls } from "./vision/sight-wrappers.js";
import { installHeightConfig, rootOf } from "./ui/height-config.js";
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
  const missing = missingSurface();
  if (missing.length) console.error(`${MODULE_ID} | this Foundry lacks ${missing.join(", ")}; sight and outlines will fail where they use it`);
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

Hooks.on("canvasTearDown", () => {
  clearSilhouettes();
  clearEdges();
});

// Apply Wall Changes Immediately (wall-config.js).
Hooks.on("renderWallConfig", (app, html) => {
  try { watchChanges(app, rootOf(app, html)); } catch (err) { errorOnce("wall-config.applyImmediately", "Apply Wall Changes Immediately failed; changes save with the window", err); }
});

// The height label on the copy of a wall its window draws (Live Wall Points off).
Hooks.on("refreshWall", wall => {
  try { labelPreview(wall); } catch (err) { errorOnce("wall-label.preview", "the wall window's preview label failed; the preview shows no heights", err); }
});

// A registered edge changed (once per door piece per frame while a door
// swings): every viewer's strips are worked out again. refreshVision redraws
// the vision with them; it is coalesced with the refresh the edge's owner asks
// for that frame.
onEdgesChanged(() => refreshPerception("redraw"));
