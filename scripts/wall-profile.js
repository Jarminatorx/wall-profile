// Wall Profile — wall and token heights, and vision that respects them the
// way real walls do. Heights apply only where the scene's Advanced Vision
// is on; otherwise Foundry's own behaviour, untouched.

import { MODULE_ID } from "./host/const.js";
import { startSettingsCache, registerSettings } from "./host/settings.js";
import { retireAdvancedLighting } from "./host/retired-settings.js";
import { log } from "./host/log.js";
import { install, tearDown } from "./host/parts.js";
import { advanceEdgeEpoch } from "./host/edge-epoch.js";
import { missingSurface } from "./host/surface.js";
import * as atv from "./vision/tokenvisibility.js";
import { seeUnderSweep } from "./vision/see-under.js";
import { strips, tokenHiding } from "./vision/shadow-strips.js";
import { onEdgesChanged, clearEdges } from "./height-model/registry.js";
import { outlines, drawOverlay } from "./ui/overlay.js";
import { contributeSections, offerWindows, standDownForOldNeighbours } from "./ui/live-windows.js";
import { wallScroll } from "./ui/wall-scroll.js";
import { heights, refreshPerception, refreshWalls } from "./vision/sight-wrappers.js";
import { heightConfig } from "./ui/height-config.js";
import { makeApi } from "./api.js";

const REFRESHERS = {
  redraw: () => refreshPerception("redraw"),
  sight: () => refreshPerception("sight"),
  all: () => refreshPerception("all"),
  walls: () => refreshWalls(),
  overlay: () => drawOverlay()
};

const PARTS = [heights, heightConfig, outlines, wallScroll, seeUnderSweep, strips];

offerWindows();

Hooks.once("init", () => {
  // Always shown (not only with Debug Logging), to check which build is loaded.
  console.log(`${MODULE_ID} | v${game.modules.get(MODULE_ID)?.version ?? "?"} loaded`);
  const missing = missingSurface();
  if (missing.length) console.error(`${MODULE_ID} | this Foundry lacks ${missing.join(", ")}; sight and outlines will fail where they use it`);
  registerSettings(REFRESHERS);
  startSettingsCache();
  const on = new Map(PARTS.map(part => [part, install(part)]));
  contributeSections();
  // Alternative Token Visibility decides which tokens are seen when active.
  const hiding = !atv.isActive() && install(tokenHiding);
  game.modules.get(MODULE_ID).api = makeApi();
  log(`init complete, see-under ${on.get(seeUnderSweep) ? "on" : "off"}, strips ${on.get(strips) ? "on" : "off"}, token hiding ${hiding ? "on" : atv.isActive() ? "left to Alternative Token Visibility" : "off"}`);
});

Hooks.once("ready", () => {
  standDownForOldNeighbours();
  retireAdvancedLighting().catch(err => console.error(`${MODULE_ID} | the retired Advanced Lighting setting could not be removed`, err));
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
