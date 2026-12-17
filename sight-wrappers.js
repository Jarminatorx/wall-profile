// sight-wrappers.js — walls and tokens with heights in Foundry's own line of
// sight: a sweep keeps a wall only when the source's height span lies within
// the wall's band, tokens see from their eye, and doors follow the
// controlled token's eye.

import { errorOnce } from "./const.js";
import { settingOr } from "./settings.js";
import { wrap } from "./compat/lib-wrapper.js";
import { wallBounds, tokenHeight, lightRangeTop, advancedLighting, heightsOn, heightsChanged } from "./height-flags.js";
import { drawLabel } from "./wall-label.js";
import { effectiveWallBounds } from "./floor.js";

let installed = false;

function moduleActive(id) {
  return game.modules.get(id)?.active === true;
}

// A token's Z size in grid spaces, or null when it has none.
export function depthOf(doc) {
  const z = Number(doc?.depth);
  return Number.isFinite(z) && z > 0 ? z : null;
}

// The eye height of a token document. A Token Height of its own wins;
// otherwise multiplier × grid distance × size × scale (automatic) or the
// default height × Z. Size is the Z size with Eye Height From Token Depth on,
// else the larger of X and Y.
export function eyeHeight(doc, { auto, multiplier, defaultHeight, fromDepth, distance, ducking }) {
  let height = tokenHeight(doc);
  if (height === null) {
    const z = fromDepth ? depthOf(doc) : null;
    if (auto) {
      const size = z ?? Math.max(Number(doc.width ?? 1), Number(doc.height ?? 1));
      const scale = (Math.abs(doc.texture?.scaleX ?? 1) + Math.abs(doc.texture?.scaleY ?? 1)) / 2;
      height = multiplier * distance * size * scale;
    } else height = defaultHeight * (z ?? 1);
  }
  if (ducking && doc.flags?.levelsautocover?.ducking) height /= 3;
  return Number(doc.elevation ?? 0) + height;
}

// A token's eye (a Token placeable or TokenDocument), at the current settings.
export function eye(token) {
  return eyeHeight(token?.document ?? token ?? {}, {
    auto: settingOr("autoTokenHeight"),
    multiplier: settingOr("tokenHeightMultiplier"),
    defaultHeight: settingOr("defaultTokenHeight"),
    fromDepth: settingOr("eyeFromDepth"),
    distance: Number(globalThis.canvas?.scene?.dimensions?.distance) || 5,
    ducking: moduleActive("levelsautocover")
  });
}

// { bottom, top } of a light, sound or token: where its sweep starts and ends.
export function sourceBounds(docOrObject) {
  const d = docOrObject?.document ?? docOrObject ?? {};
  if (d.documentName === "Token") return { bottom: Number(d.elevation ?? 0), top: eye(d) };
  return { bottom: d.elevation ?? -Infinity, top: lightRangeTop(d) ?? d.elevation ?? Infinity };
}

// Each sweep's height span { b, t }, set when it is initialised.
const spans = new WeakMap();

export function spanOf(poly) {
  return spans.get(poly) ?? null;
}

export function setSpan(poly, span) {
  spans.set(poly, span);
}

let currentElevation = null;
let lastHeightsOn = null;

export function currentTokenElevation() {
  return currentElevation;
}

function resetViewer() {
  currentElevation = null;
  lastHeightsOn = null;
}

function withinRange(value, bottom, top) {
  return value >= (bottom ?? -Infinity) && value <= (top ?? Infinity);
}

function refreshDarknessRegions() {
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
        mesh.visible = currentElevation === null || withinRange(currentElevation, elevation?.bottom, elevation?.top);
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
  if (!globalThis.canvas?.ready) return;
  const controlled = canvas.tokens?.controlled ?? [];
  const token = controlled.find(t => t.document?.sight?.enabled) ?? controlled[0] ?? null;
  if (!token && !game.user?.isGM) return;
  const elevation = token ? eye(token) : null;
  const on = heightsOn();
  const changed = (elevation !== currentElevation && on) || on !== lastHeightsOn;
  currentElevation = elevation;
  lastHeightsOn = on;
  if (!changed) return;
  refreshDarknessRegions();
  refreshPerception("all");
}

export function testEdgeInclusion(wrapped, edge, ...rest) {
  const result = wrapped(edge, ...rest);
  const wall = edge?.object;
  if (!result || !wall || !heightsOn()) return result;
  const span = spans.get(this);
  if (!span) return result;
  const { bottom, top } = effectiveWallBounds(wall, { poly: this });
  return span.b >= bottom && span.t <= top;
}

function isInstance(object, cls) {
  return typeof cls === "function" && object instanceof cls;
}

// The height span a sweep tests walls against: a token's eye (its feet to
// its eye when it moves), a light's or sound's own range, or the controlled
// token's eye for a light with Advanced Lighting off.
export function sweepSpan(object, type) {
  const P = foundry.canvas.placeables;
  if (isInstance(object, P.Token)) {
    const e = eye(object);
    return { b: type === "move" ? Number(object.document?.elevation ?? 0) : e, t: e };
  }
  if (isInstance(object, P.AmbientLight) || isInstance(object, P.AmbientSound)) {
    const doc = object.document ?? {};
    if (settingOr("advancedLighting") || advancedLighting(doc) || currentElevation === null) {
      const { bottom, top } = sourceBounds(doc);
      return { b: bottom, t: top };
    }
    return { b: currentElevation, t: currentElevation };
  }
  return { b: -Infinity, t: Infinity };
}

export function sweepInitialize(wrapped, ...args) {
  const [origin, config = {}] = args;
  const object = config?.source?.object ?? origin?.object;
  if (object) spans.set(this, sweepSpan(object, config?.type));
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
  if (currentElevation !== null && heightsOn(wall.scene)) {
    const { bottom, top } = effectiveWallBounds(wall);
    inRange = withinRange(currentElevation, bottom, top);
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
