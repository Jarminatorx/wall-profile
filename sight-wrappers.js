// sight-wrappers.js — walls and tokens with heights in Foundry's own line of
// sight: a sweep keeps a wall only when the source's height span lies within
// the wall's band, tokens see from their eye, and doors follow the
// controlled token's eye.

import { errorOnce } from "./const.js";
import { wrap } from "./compat/lib-wrapper.js";
import { wallBounds, heightsOn, heightsChanged } from "./height-flags.js";
import { drawLabel } from "./wall-label.js";
import { eye } from "./height-model/eye.js";
import { effectiveWallBounds } from "./height-model/heights.js";
import { levelOfSweep } from "./height-model/floor.js";
import { spanOf, setSpan, sweepSpan, sweepObject } from "./height-model/sweeps.js";
import { currentTokenElevation, resetViewer, updateViewer } from "./height-model/viewer.js";

let installed = false;

function withinRange(value, bottom, top) {
  return value >= (bottom ?? -Infinity) && value <= (top ?? Infinity);
}

function refreshDarknessRegions() {
  const viewer = currentTokenElevation();
  const RegionMesh = globalThis.foundry?.canvas?.placeables?.regions?.RegionMesh;
  const lists = [
    globalThis.canvas?.effects?.illumination?.darknessLevelMeshes?.children,
    globalThis.canvas?.visibility?.vision?.light?.global?.meshes?.children
  ];
  if (RegionMesh) {
    for (const list of lists) {
      for (const mesh of list ?? []) {
        if (!(mesh instanceof RegionMesh)) continue;
        const elevation = mesh.region?.document?.elevation;
        mesh.visible = viewer === null || withinRange(viewer, elevation?.bottom, elevation?.top);
      }
    }
  }
  globalThis.canvas?.effects?.illumination?.invalidateDarknessLevelContainer?.(true);
}

let lightTimer = null;
function reinitializeLightsSoon() {
  clearTimeout(lightTimer);
  lightTimer = setTimeout(() => {
    lightTimer = null;
    if (!globalThis.canvas?.ready) return;
    for (const p of [...(canvas.lighting?.placeables ?? []), ...(canvas.tokens?.placeables ?? [])]) {
      try { p.initializeLightSource?.(); } catch (err) { errorOnce("sight.lightSource", "a light source failed to initialise after a height change; it keeps its old shape", err); }
    }
    refreshDarknessRegions();
  }, 16);
}

// What a change needs redrawn:
//   "redraw":  the vision mask (strips are cut as it is drawn)
//   "sight":   every vision source swept again, then redrawn
//   "sources": every light, sound and vision source worked out again
//   "all":     the same, and every light's and token's light source rebuilt
export function refreshPerception(level) {
  if (!globalThis.canvas?.ready) return;
  if (level === "redraw") return canvas.perception.update({ refreshVision: true });
  if (level === "sight") return canvas.perception.update({ initializeVision: true, refreshVision: true });
  canvas.perception.update({
    initializeLightSources: true,
    initializeSounds: true,
    initializeVision: true,
    refreshLighting: true,
    refreshSounds: true,
    refreshOcclusion: true,
    refreshVision: true
  });
  if (level === "all") reinitializeLightsSoon();
}

export function updateCurrentTokenElevation() {
  if (!globalThis.canvas?.ready || !updateViewer()) return;
  refreshDarknessRegions();
  refreshPerception("all");
}

export function testEdgeInclusion(wrapped, edge, ...rest) {
  const result = wrapped(edge, ...rest);
  const wall = edge?.object;
  if (!result || !wall || !heightsOn()) return result;
  const span = spanOf(this);
  if (!span) return result;
  const { bottom, top } = effectiveWallBounds(wall, levelOfSweep(this));
  return span.b >= bottom && span.t <= top;
}

export function sweepInitialize(wrapped, ...args) {
  const [origin, config = {}] = args;
  const object = sweepObject(origin, config);
  if (object) setSpan(this, sweepSpan(object, config?.type));
  return wrapped(...args);
}

export function sourceDataAtEye(wrapped, ...args) {
  const data = wrapped(...args);
  if (data) data.elevation = eye(this);
  return data;
}

// A token update that moves its eye (a Token Height or Z size change) redraws
// what every source sees.
const lastEye = new WeakMap();
export function tokenOnUpdate(wrapped, ...args) {
  const result = wrapped(...args);
  const e = eye(this);
  if (lastEye.has(this) && lastEye.get(this) !== e) refreshPerception("all");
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
  let inRange = true;
  const viewer = currentTokenElevation();
  if (viewer !== null && heightsOn(wall.scene)) {
    const { bottom, top } = effectiveWallBounds(wall);
    inRange = withinRange(viewer, bottom, top);
  }
  for (const mesh of wall.doorMeshes ?? []) {
    if (!inRange) { mesh.visible = false; hiddenMeshes.add(mesh); }
    else if (hiddenMeshes.delete(mesh)) mesh.visible = true;
  }
  return result && inRange;
}

export function doorMeshElevation(wrapped) {
  const { bottom } = wallBounds(this.object?.document);
  return Number.isFinite(bottom) ? bottom + 0.001 : wrapped();
}

export function doorMeshSort(wrapped) {
  const { bottom } = wallBounds(this.object?.document);
  return Number.isFinite(bottom) ? Infinity : wrapped();
}

export function wallRefresh(wrapped, ...args) {
  const result = wrapped(...args);
  if (this.line) drawLabel(this, wallBounds(this), this.coords);
  return result;
}

export function refreshWalls() {
  for (const wall of globalThis.canvas?.walls?.placeables ?? []) {
    try { wall.refresh(); } catch (err) { errorOnce("sight.wallRefresh", "a wall failed to redraw; its height label may be stale", err); }
  }
}

const WRAPPERS = [
  ["foundry.canvas.geometry.ClockwiseSweepPolygon.prototype._testEdgeInclusion", testEdgeInclusion, "WRAPPER", { perf_mode: "FAST" }],
  ["foundry.canvas.geometry.ClockwiseSweepPolygon.prototype.initialize", sweepInitialize, "WRAPPER", {}],
  ["foundry.canvas.placeables.Token.prototype._getVisionSourceData", sourceDataAtEye, "WRAPPER", {}],
  ["foundry.canvas.placeables.Token.prototype._getLightSourceData", sourceDataAtEye, "WRAPPER", {}],
  ["CONFIG.Token.objectClass.prototype._onUpdate", tokenOnUpdate, "WRAPPER", {}],
  ["foundry.canvas.containers.DoorControl.prototype.isVisible", doorVisible, "WRAPPER", {}],
  ["foundry.canvas.containers.DoorMesh.prototype.elevation", doorMeshElevation, "MIXED", { perf_mode: "FAST" }],
  ["foundry.canvas.containers.DoorMesh.prototype.sort", doorMeshSort, "MIXED", { perf_mode: "FAST" }],
  ["foundry.canvas.placeables.Wall.prototype.refresh", wallRefresh, "WRAPPER", {}]
];

export function installHeights() {
  if (installed) return false;
  for (const wrapper of WRAPPERS) wrap(...wrapper);
  for (const hook of ["updateToken", "controlToken", "updateScene", "canvasReady"]) {
    Hooks.on(hook, () => updateCurrentTokenElevation());
  }
  Hooks.on("canvasInit", resetViewer);
  Hooks.on("updateScene", (scene, changes) => {
    if (scene === globalThis.canvas?.scene && heightsChanged(changes)) refreshWalls();
  });
  Hooks.on("updateWall", (doc, changes) => {
    if (!heightsChanged(changes)) return;
    refreshPerception("sources");
    try { doc?.object?.refresh?.(); } catch (err) { errorOnce("sight.wallRefresh", "a wall failed to redraw; its height label may be stale", err); }
  });
  Hooks.on("activateWallsLayer", refreshWalls);
  installed = true;
  return true;
}
