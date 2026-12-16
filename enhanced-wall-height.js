// Enhanced Wall Height — vision that respects wall heights the way real
// walls do. Walls get their heights from Wall Height when it is active, and
// otherwise from this module's own copy of it (heights.js, 0.7). Heights
// apply only where the scene's Advanced Vision is on; otherwise Foundry's
// own behaviour, untouched.
//
// 0.1: (1) seeing under raised walls (see-under.js).
// 0.2: (2) shadow strips behind walls lower than the eye (shadow-strips.js).
// 0.4.9: the wall's window keeps the wall live (wall-config.js).
// 0.3: floors at the scene level's base,
//      tokens seen over a wall drawn above the fog, the outline view (overlay.js).

import { MODULE_ID, log, setBypass, clearSettingsCache, startSettingsCache } from "./const.js";
import * as libWrapperCompat from "./compat/lib-wrapper.js";
import * as wallHeight from "./compat/wall-height.js";
import * as atv from "./compat/tokenvisibility.js";
import * as slowDoors from "./compat/slow-doors.js";
import { identifyEdgesWrapper, seeUnder, sweepEye } from "./see-under.js";
import { refreshVisibilityWrapper, testLOSWrapper, sourceInfo, tokenHidden, clearSilhouettes, measureStrips, doorsMoved } from "./shadow-strips.js";
import { pushFactor } from "./geometry.js";
import { floorAt } from "./floor.js";
import { vantage, leanShare, leanSettings, DEFAULT_INSET, DEFAULT_RANGE } from "./lean.js";
import { installTokenHeight, eyesChanged } from "./token-height.js";
import { installOverlay, drawOverlay } from "./overlay.js";
import { createPreviewWrapper, labelPreview, watchChanges } from "./wall-config.js";
import { installWallScroll } from "./wall-scroll.js";
import { kit } from "./panel.js";
import { installHeights, registerHeightSettings, importWallHeightSettings, wallHeightModuleActive, builtInActive } from "./heights.js";
import { installHeightConfig } from "./height-config.js";

let seeUnderAvailable = false, stripsAvailable = false, tokenHidingAvailable = false;

// Sight polygons must be swept again for a change to show.
function refreshVision() {
  // initializeVision rebuilds every vision source's line-of-sight sweep (and so
  // the strips, cached on it); refreshVision redraws the vision mask with them.
  if (globalThis.canvas?.ready) canvas.perception.update({ initializeVision: true, refreshVision: true });
}

// Every setting clears the settings cache (const.js) before its own onChange.
function register(key, config) {
  game.settings.register(MODULE_ID, key, { ...config, onChange: (...args) => { clearSettingsCache(); config.onChange?.(...args); } });
}

Hooks.once("init", () => {
  // Always shown (not only with Debug Logging), to check which build is loaded.
  console.log(`${MODULE_ID} | v${game.modules.get(MODULE_ID)?.version ?? "?"} loaded`);
  try { kit.installStyles(); } catch (err) { log(`panel kit styles: ${err?.message ?? err}`); }
  register("enabled", {
    name: "ENHANCEDWALLHEIGHT.Settings.Enabled.Name",
    hint: "ENHANCEDWALLHEIGHT.Settings.Enabled.Hint",
    scope: "world",
    config: true,
    type: Boolean,
    default: true,
    onChange: refreshVision
  });
  register("debug", {
    name: "ENHANCEDWALLHEIGHT.Settings.Debug.Name",
    hint: "ENHANCEDWALLHEIGHT.Settings.Debug.Hint",
    scope: "client",
    config: true,
    type: Boolean,
    default: false
  });
  register("quality", {
    name: "ENHANCEDWALLHEIGHT.Settings.Quality.Name",
    hint: "ENHANCEDWALLHEIGHT.Settings.Quality.Hint",
    scope: "client",
    config: true,
    type: String,
    choices: {
      high: "ENHANCEDWALLHEIGHT.Settings.Quality.High",
      medium: "ENHANCEDWALLHEIGHT.Settings.Quality.Medium",
      low: "ENHANCEDWALLHEIGHT.Settings.Quality.Low"
    },
    default: "high",
    // Strips are cached per line of sight and quality: a redraw picks the new level up.
    onChange: () => { if (globalThis.canvas?.ready) canvas.perception.update({ refreshVision: true }); }
  });
  register("outlines", {
    name: "ENHANCEDWALLHEIGHT.Settings.Outlines.Name",
    hint: "ENHANCEDWALLHEIGHT.Settings.Outlines.Hint",
    scope: "client",
    config: true,
    type: String,
    choices: {
      off: "ENHANCEDWALLHEIGHT.Settings.Outlines.Off",
      controlled: "ENHANCEDWALLHEIGHT.Settings.Outlines.Controlled",
      all: "ENHANCEDWALLHEIGHT.Settings.Outlines.All"
    },
    default: "off",
    onChange: () => drawOverlay()
  });
  register("liveWallPoints", {
    name: "ENHANCEDWALLHEIGHT.Settings.LiveWallPoints.Name",
    hint: "ENHANCEDWALLHEIGHT.Settings.LiveWallPoints.Hint",
    scope: "client",
    config: true,
    type: Boolean,
    default: true
  });
  register("applyImmediately", {
    name: "ENHANCEDWALLHEIGHT.Settings.ApplyImmediately.Name",
    hint: "ENHANCEDWALLHEIGHT.Settings.ApplyImmediately.Hint",
    scope: "client",
    config: true,
    type: Boolean,
    default: true
  });
  register("scrollHeights", {
    name: "ENHANCEDWALLHEIGHT.Settings.ScrollHeights.Name",
    hint: "ENHANCEDWALLHEIGHT.Settings.ScrollHeights.Hint",
    scope: "client",
    config: true,
    type: Boolean,
    default: true
  });
  register("lean", {
    name: "ENHANCEDWALLHEIGHT.Settings.Lean.Name",
    hint: "ENHANCEDWALLHEIGHT.Settings.Lean.Hint",
    scope: "world",
    config: true,
    type: Boolean,
    default: true,
    onChange: refreshVision
  });
  register("leanInset", {
    name: "ENHANCEDWALLHEIGHT.Settings.LeanInset.Name",
    hint: "ENHANCEDWALLHEIGHT.Settings.LeanInset.Hint",
    scope: "world",
    config: true,
    type: Number,
    default: DEFAULT_INSET,
    onChange: refreshVision
  });
  register("leanRange", {
    name: "ENHANCEDWALLHEIGHT.Settings.LeanRange.Name",
    hint: "ENHANCEDWALLHEIGHT.Settings.LeanRange.Hint",
    scope: "world",
    config: true,
    type: Number,
    default: DEFAULT_RANGE,
    onChange: refreshVision
  });
  register("eyeFromDepth", {
    name: "ENHANCEDWALLHEIGHT.Settings.EyeFromDepth.Name",
    hint: "ENHANCEDWALLHEIGHT.Settings.EyeFromDepth.Hint",
    scope: "world",
    config: true,
    type: Boolean,
    default: true,
    onChange: () => eyesChanged()
  });
  // Wall Height's own settings stand in while it is active.
  if (!wallHeightModuleActive()) registerHeightSettings(register);
  startSettingsCache();
  if (installHeights()) installHeightConfig();
  installOverlay();
  installTokenHeight();
  installWallScroll();

  // The wall's window (wall-config.js): the real wall stays live while it's open.
  let livePoints = false;
  // Where V14 keeps the wall's window class; the last is the registered sheet itself.
  const sheetKey = Object.keys(globalThis.CONFIG?.Wall?.sheetClasses?.base ?? {})[0];
  const candidates = [
    ["foundry.applications.sheets.WallConfig.prototype._createPreview", () => foundry.applications?.sheets?.WallConfig?.prototype?._createPreview],
    ["foundry.applications.sheets.PlaceableConfig.prototype._createPreview", () => foundry.applications?.sheets?.PlaceableConfig?.prototype?._createPreview],
    [`CONFIG.Wall.sheetClasses.base["${sheetKey}"].cls.prototype._createPreview`, () => sheetKey && CONFIG.Wall.sheetClasses.base[sheetKey]?.cls?.prototype?._createPreview]
  ];
  for (const [target, find] of candidates) {
    let fn; try { fn = find(); } catch { fn = null; }
    if (typeof fn !== "function") continue;
    try { livePoints = libWrapperCompat.register(MODULE_ID, target, createPreviewWrapper, "MIXED"); break; }
    catch (err) { log(`no ${target} to wrap: ${err?.message ?? err}`); }
  }
  if (!livePoints) console.warn(`${MODULE_ID} | Live Wall Points unavailable: no wall window preview to replace in this Foundry version.`);

  try {
    seeUnderAvailable = libWrapperCompat.register(MODULE_ID,
      "foundry.canvas.geometry.ClockwiseSweepPolygon.prototype._identifyEdges",
      identifyEdgesWrapper, "WRAPPER", { perf_mode: "FAST" });
  } catch (err) { log(`no _identifyEdges to wrap: ${err?.message ?? err}`); }
  try {
    stripsAvailable = libWrapperCompat.register(MODULE_ID,
      "foundry.canvas.groups.CanvasVisibility.prototype.refreshVisibility",
      refreshVisibilityWrapper, "WRAPPER", { perf_mode: "FAST" });
  } catch (err) { log(`no refreshVisibility to wrap: ${err?.message ?? err}`); }
  // Alternative Token Visibility decides which tokens are seen when active.
  if (!atv.isActive()) {
    try {
      tokenHidingAvailable = libWrapperCompat.register(MODULE_ID,
        "foundry.canvas.perception.DetectionMode.prototype._testLOS",
        testLOSWrapper, "WRAPPER", { perf_mode: "FAST" });
    } catch (err) { log(`no _testLOS to wrap: ${err?.message ?? err}`); }
  }

  const module = game.modules.get(MODULE_ID);
  if (module) module.api = {
    // Whether height-aware sight is on in this scene (heights available, Advanced Vision on, this module enabled).
    heightsApply: (scene) => wallHeight.heightsApply(scene),
    // Who gives walls their heights: "enhanced-wall-height" (built in), "wall-height", or null.
    heightsProvider: () => (builtInActive() ? "enhanced-wall-height" : wallHeightModuleActive() ? "wall-height" : null),
    // k = (eye - floor) / (eye - h): how far past a wall's edge a line of sight over or under it meets the floor.
    pushFactor,
    // The ground height behind a wall for a line of sight (Wall Murals and
    // others use the same rule): floorAt({ source }) for a vision source
    // (the level its sight is on), floorAt({ level }) for a level, floorAt()
    // for the viewed level. Heightmaps' terrain answers through it later.
    floorAt: (context = {}) => floorAt(context ?? {}),
    // Lean: where a vision source looks over a low wall's segment a-b from
    // ({x, y}; its centre when Lean is off). Wall Murals and others can
    // cast their eye shadow from the same point.
    leanPoint: (visionSource, a, b) => vantage(visionSource, a, b),
    // The lean's fade for that source and wall, 0..1 (1 = full lean at the
    // wall, 0 at Lean Range or with Lean off; smoothstep between), and the
    // lean's settings { on, inset, range } in scene units.
    leanFade: (visionSource, a, b) => leanShare(visionSource, a, b),
    leanSettings: () => leanSettings(),
    // For diagnostics: the eye a sight sweep uses, and the see-under step on a sweep.
    sweepEye,
    seeUnder,
    // For diagnostics: a vision source's low walls and strips, and whether a token at a point is hidden behind one.
    sourceInfo,
    tokenHidden,
    // Benchmarks only (macros/benchmark.js): switch the module off on this
    // client for a moment, without touching the world setting.
    setBypass,
    // Benchmarks: a vision source's strips worked out fresh at a quality ("high", "medium", "low").
    measureStrips
  };
  log(`init complete, heights ${builtInActive() ? "built in" : wallHeightModuleActive() ? "from Wall Height" : "off"}, see-under ${seeUnderAvailable ? "on" : "off"}, strips ${stripsAvailable ? "on" : "off"}, live wall points ${livePoints ? "on" : "off"}, token hiding ${tokenHidingAvailable ? "on" : atv.isActive() ? "left to Alternative Token Visibility" : "off"}`);
});

// One message about dependencies: console for everyone, a notification for
// the GM (who can install or disable modules).
Hooks.once("ready", () => {
  if (builtInActive()) importWallHeightSettings().catch(err => log(`settings import: ${err?.message ?? err}`));
  const key = !libWrapperCompat.isActive() ? "NoLibWrapper"
    : wallHeightModuleActive() ? "WallHeightRedundant"
    : !builtInActive() ? "NoHeights" : null;
  if (!key) return;
  const message = game.i18n.localize(`ENHANCEDWALLHEIGHT.Warnings.${key}`);
  console.warn(`${MODULE_ID} | ${message}`);
  if (game.user.isGM) ui.notifications.warn(message);
});

Hooks.on("canvasTearDown", () => clearSilhouettes());

// This module's rows in Game Settings: one compact line each (panel kit).
Hooks.on("renderSettingsConfig", (app, element) => {
  const root = element instanceof HTMLElement ? element : element?.[0] ?? app?.element;
  try { kit.settings.compact(root, { module: MODULE_ID }); } catch (err) { log(`settings layout: ${err?.message ?? err}`); }
});

// Wall Height's numbers on a wall, after a height change on a layer other
// than walls (Wall Height only redraws them on the walls layer).
Hooks.on("updateWall", (doc, changes) => {
  try { wallHeight.refreshLabelAfter(doc, changes); } catch (err) { log(`wall label: ${err?.message ?? err}`); }
});

// Apply Wall Changes Immediately (wall-config.js).
Hooks.on("renderWallConfig", (app, html) => {
  const root = html instanceof HTMLElement ? html : html?.[0] ?? app?.element;
  try { watchChanges(app, root); } catch (err) { log(`apply immediately: ${err?.message ?? err}`); }
});

// Wall Height's label on the copy of a wall its window draws (Live Wall Points off).
Hooks.on("refreshWall", wall => {
  try { labelPreview(wall); } catch (err) { log(`wall label: ${err?.message ?? err}`); }
});

// A Slow Doors door moved (once per door per frame while it swings, once
// when it stops): its piece edges are new, so every viewer's strips are
// worked out again. refreshVision redraws the vision with them; it is
// coalesced with the refresh Slow Doors itself asks for that frame.
slowDoors.onEdgesChanged(wallDoc => {
  doorsMoved();
  if (globalThis.canvas?.ready) canvas.perception.update({ refreshVision: true });
});
