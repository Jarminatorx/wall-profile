// sight-wrappers.js — walls and tokens with heights in Foundry's own line of
// sight: a sweep keeps a wall only when the source's height span lies within
// the wall's band, tokens see from their eye, and doors follow the
// controlled token's eye.

import { errorOnce } from "../host/log.js";
import { wrap } from "../host/lib-wrapper.js";
import { wallBounds, heightsChanged } from "../host/height-flags.js";
import { drawLabel, placeLabel } from "../ui/wall-label.js";
import { eye } from "../height-model/eye.js";
import { sweepBounds, blocks } from "../height-model/heights.js";
import { levelOfSweep } from "../height-model/floor.js";
import { recordedSpan, recordSpan, objectSpan, sweepObject } from "../height-model/sweeps.js";
import { currentTokenElevation, resetViewer, updateViewer } from "../height-model/viewer.js";

function withinRange(value, bottom, top) {
  return value >= (bottom ?? -Infinity) && value <= (top ?? Infinity);
}

function refreshDarknessRegions() {
  const viewer = currentTokenElevation();
  const { RegionMesh } = foundry.canvas.placeables.regions;
  const { illumination } = canvas.effects;
  for (const list of [illumination.darknessLevelMeshes.children, canvas.visibility.vision.light.global.meshes.children]) {
    for (const mesh of list) {
      if (!(mesh instanceof RegionMesh)) continue;
      const { bottom, top } = mesh.region.document.elevation;
      mesh.visible = viewer === null || withinRange(viewer, bottom, top);
    }
  }
  illumination.invalidateDarknessLevelContainer(true);
}

let lightTimer = null;
const lightsDue = new Set();
// Selecting another token releases the first: the wait makes one rebuild of the two changes.
function rebuildLightsSoon(placeables) {
  for (const p of placeables) lightsDue.add(p);
  clearTimeout(lightTimer);
  lightTimer = setTimeout(() => {
    const due = [...lightsDue];
    lightsDue.clear();
    lightTimer = null;
    if (!canvas.ready) return;
    for (const p of due) {
      if (p.destroyed) continue;
      try { p.initializeLightSource(); } catch (err) { errorOnce("sight.lightSource", "a light source failed to initialise after a height change; it keeps its old shape", err); }
    }
    refreshDarknessRegions();
  }, 16);
}

const lightsFor = {
  viewer: () => [],
  all: () => [...canvas.lighting.placeables, ...canvas.tokens.placeables]
};

// What a change needs redrawn:
//   "redraw":  the vision mask (strips are cut as it is drawn)
//   "sight":   every vision source swept again, then redrawn
//   "sources": every light, sound and vision source worked out again
//   "viewer":  every sound and vision source, and no light
//   "all":     every sound and vision source, and every light's and token's light source built from fresh data
export function refreshPerception(level) {
  if (!canvas.ready) return;
  if (level === "redraw") return canvas.perception.update({ refreshVision: true });
  if (level === "sight") return canvas.perception.update({ initializeVision: true, refreshVision: true });
  const rebuilt = lightsFor[level];
  canvas.perception.update({
    // rebuildLightsSoon builds these levels' lights; with this flag Foundry would build every light as well.
    ...(!rebuilt && { initializeLightSources: true }),
    initializeSounds: true,
    initializeVision: true,
    refreshLighting: true,
    refreshSounds: true,
    refreshOcclusion: true,
    refreshVision: true
  });
  if (rebuilt) rebuildLightsSoon(rebuilt());
}

export function updateCurrentTokenElevation() {
  if (!canvas.ready) return;
  const change = updateViewer();
  if (!change) return;
  refreshDarknessRegions();
  refreshPerception(change);
}

// Foundry slides a token to its new elevation: when updateToken fires, the token is still at the old one.
export async function readEyeAfterMove(doc) {
  await doc.object?.movementAnimationPromise;
  updateCurrentTokenElevation();
}

export function testEdgeInclusion(wrapped, edge, ...rest) {
  const result = wrapped(edge, ...rest);
  const wall = edge.object;
  if (!result || !wall) return result;
  const span = recordedSpan(this);
  if (!span) return result;
  return blocks(span, sweepBounds(wall, levelOfSweep(this)));
}

export function sweepInitialize(wrapped, ...args) {
  const [origin, config = {}] = args;
  const object = sweepObject(origin, config);
  if (object) recordSpan(this, objectSpan(object, config.type));
  return wrapped(...args);
}

export function sourceDataAtEye(wrapped, ...args) {
  const data = wrapped(...args);
  if (data) data.elevation = eye(this);
  return data;
}

// A token update that moves its eye (a Token Height or Z size change) redraws
// what every source sees. Of the lights, only the token's own sits at that eye.
// A token's first update has no eye to compare with, so it redraws too.
const lastEye = new WeakMap();
export function tokenOnUpdate(wrapped, ...args) {
  const result = wrapped(...args);
  const e = eye(this);
  if (lastEye.get(this) !== e) {
    refreshPerception("viewer");
    rebuildLightsSoon([this]);
  }
  lastEye.set(this, e);
  return result;
}

// Core never sets a door mesh's visibility, so only meshes the height test hid
// are shown again; fog keeps drawing the rest dimmed.
const hiddenMeshes = new WeakSet();

export function doorVisible(wrapped, ...args) {
  const result = wrapped(...args);
  const wall = this.wall;
  if (!wall) return result;
  const viewer = currentTokenElevation();
  const inRange = viewer === null || blocks({ b: viewer, t: viewer }, sweepBounds(wall));
  for (const mesh of wall.doorMeshes ?? []) {
    if (!inRange) { mesh.visible = false; hiddenMeshes.add(mesh); }
    else if (hiddenMeshes.delete(mesh)) mesh.visible = true;
  }
  return result && inRange;
}

export function doorMeshElevation(wrapped) {
  const { bottom } = wallBounds(this.object.document);
  return Number.isFinite(bottom) ? bottom + 0.001 : wrapped();
}

export function doorMeshSort(wrapped) {
  const { bottom } = wallBounds(this.object.document);
  return Number.isFinite(bottom) ? Infinity : wrapped();
}

export function wallRefresh(wrapped, ...args) {
  const result = wrapped(...args);
  if (this.line) drawLabel(this, wallBounds(this), this.coords);
  return result;
}

export function refreshWalls() {
  if (!canvas.ready) return;
  for (const wall of canvas.walls.placeables) {
    try { wall.refresh(); } catch (err) { errorOnce("sight.wallRefresh", "a wall failed to redraw; its height label may be stale", err); }
  }
}

export const heights = {
  wraps: [
    ["foundry.canvas.geometry.ClockwiseSweepPolygon.prototype._testEdgeInclusion", testEdgeInclusion, "WRAPPER", { perf_mode: "FAST" }],
    ["foundry.canvas.geometry.ClockwiseSweepPolygon.prototype.initialize", sweepInitialize, "WRAPPER", {}],
    ["foundry.canvas.placeables.Token.prototype._getVisionSourceData", sourceDataAtEye, "WRAPPER", {}],
    ["foundry.canvas.placeables.Token.prototype._getLightSourceData", sourceDataAtEye, "WRAPPER", {}],
    ["CONFIG.Token.objectClass.prototype._onUpdate", tokenOnUpdate, "WRAPPER", {}],
    ["foundry.canvas.containers.DoorControl.prototype.isVisible", doorVisible, "WRAPPER", {}],
    ["foundry.canvas.containers.DoorMesh.prototype.elevation", doorMeshElevation, "MIXED", { perf_mode: "FAST" }],
    ["foundry.canvas.containers.DoorMesh.prototype.sort", doorMeshSort, "MIXED", { perf_mode: "FAST" }],
    ["foundry.canvas.placeables.Wall.prototype.refresh", wallRefresh, "WRAPPER", {}]
  ],
  hooks: [
    ...["updateToken", "controlToken", "updateScene", "canvasReady"].map(hook => [hook, () => updateCurrentTokenElevation()]),
    ["moveToken", readEyeAfterMove],
    ["canvasInit", resetViewer],
    ["updateScene", (scene, changes) => {
      if (scene === canvas.scene && heightsChanged(changes)) refreshWalls();
    }],
    ["updateWall", (doc, changes) => {
      if (!heightsChanged(changes)) return;
      refreshPerception("sources");
      try { doc.object?.refresh(); } catch (err) { errorOnce("sight.wallRefresh", "a wall failed to redraw; its height label may be stale", err); }
    }],
    // Foundry redraws a moved wall without calling its refresh().
    ["refreshWall", wall => {
      try { placeLabel(wall); } catch (err) { errorOnce("sight.wallLabel", "a wall's height label failed to follow it", err); }
    }],
    ["activateWallsLayer", refreshWalls]
  ]
};
