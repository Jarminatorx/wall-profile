// heights.js — wall and token heights built into Enhanced Wall Height (0.7).
// Reads and writes Wall Height 7.0.8's data and provides its globalThis.WallHeight
// API, so scenes and modules made for it keep working. Runs only while the Wall
// Height module is not active.

import { MODULE_ID, log, setting } from "./const.js";
import * as libWrapperCompat from "./compat/lib-wrapper.js";
import { eyeWithDepth } from "./token-height.js";
import { heightsChanged } from "./compat/wall-height.js";

export const DATA_SCOPE = "wall-height";
export const LABEL_NAME = "wall-height-text";

let installed = false;

export function wallHeightModuleActive() {
  return game.modules.get(DATA_SCOPE)?.active === true;
}

export function builtInActive() {
  return installed;
}

function moduleActive(id) {
  return game.modules.get(id)?.active === true;
}

export const SETTINGS = {
  wallLabels: { type: Boolean, default: true, from: "enableWallText", onChange: () => refreshWalls() },
  autoTokenHeight: { type: Boolean, default: true, from: "autoLOSHeight", onChange: () => schedulePerceptionUpdate() },
  defaultTokenHeight: { type: Number, default: 6, from: "defaultLosHeight", onChange: () => schedulePerceptionUpdate() },
  tokenHeightMultiplier: { type: Number, default: 0.89, range: { min: 0.1, max: 2, step: 0.01 }, from: "losHeightMulti", onChange: () => schedulePerceptionUpdate() },
  advancedLighting: { type: Boolean, default: true, from: "globalAdvancedLighting", onChange: () => schedulePerceptionUpdate() }
};

function settingOr(key) {
  return setting(key) ?? SETTINGS[key].default;
}

export function registerHeightSettings(register) {
  for (const [key, { type, default: value, range, onChange }] of Object.entries(SETTINGS)) {
    const label = key[0].toUpperCase() + key.slice(1);
    const config = {
      name: `ENHANCEDWALLHEIGHT.Settings.${label}.Name`,
      hint: `ENHANCEDWALLHEIGHT.Settings.${label}.Hint`,
      scope: "world",
      config: true,
      type,
      default: value,
      onChange
    };
    if (range) config.range = range;
    register(key, config);
  }
  register("heightsImported", { scope: "world", config: false, type: Boolean, default: false });
}

function storedValue(raw) {
  if (typeof raw !== "string") return raw;
  try { return JSON.parse(raw); } catch { return undefined; }
}

export async function importWallHeightSettings() {
  if (!game.user?.isGM || setting("heightsImported") === true) return 0;
  let storage;
  try { storage = game.settings.storage.get("world"); } catch { storage = null; }
  let copied = 0;
  for (const [key, { default: fallback, from }] of Object.entries(SETTINGS)) {
    let stored;
    try { stored = storage?.getSetting?.(`${DATA_SCOPE}.${from}`); } catch { stored = undefined; }
    if (stored?.value === undefined) continue;
    const value = storedValue(stored.value);
    if (value === undefined || typeof value !== typeof fallback) continue;
    await game.settings.set(MODULE_ID, key, value);
    copied++;
  }
  await game.settings.set(MODULE_ID, "heightsImported", true);
  log(`Wall Height settings imported: ${copied}`);
  return copied;
}

export function getWallBounds(wallOrDoc) {
  const doc = wallOrDoc?.document ?? wallOrDoc;
  const f = doc?.flags?.[DATA_SCOPE] ?? {};
  return {
    top: Number.isFinite(f.top) ? f.top : Infinity,
    bottom: Number.isFinite(f.bottom) ? f.bottom : -Infinity
  };
}

export function advancedVision(scene = globalThis.canvas?.scene) {
  if (!scene) return true;
  return scene.flags?.[DATA_SCOPE]?.advancedVision ?? true;
}

export function baseEye(token) {
  const doc = token?.document ?? {};
  let height = doc.flags?.[DATA_SCOPE]?.tokenHeight;
  if (typeof height !== "number" || !Number.isFinite(height) || height === 0) {
    if (settingOr("autoTokenHeight")) {
      const distance = Number(globalThis.canvas?.scene?.dimensions?.distance) || 5;
      const size = Math.max(Number(doc.width ?? 1), Number(doc.height ?? 1));
      const scale = (Math.abs(doc.texture?.scaleX ?? 1) + Math.abs(doc.texture?.scaleY ?? 1)) / 2;
      height = Number(settingOr("tokenHeightMultiplier")) * distance * size * scale;
    } else height = Number(settingOr("defaultTokenHeight"));
  }
  if (moduleActive("levelsautocover") && doc.flags?.levelsautocover?.ducking) height /= 3;
  return Number(doc.elevation ?? 0) + height;
}

const baseEyeGetter = function () { return baseEye(this); };

let currentElevation = null;
let currentToken = null;
let lastAdvancedVision = null;

export function currentTokenElevation() {
  return currentElevation;
}

function resetViewer() {
  currentElevation = null;
  currentToken = null;
  lastAdvancedVision = null;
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
      try { p.initializeLightSource?.(); } catch (err) { log(`light source: ${err?.message ?? err}`); }
    }
    refreshDarknessRegions();
  }, 16);
}

export function schedulePerceptionUpdate(reinitializeLights = true) {
  if (!globalThis.canvas?.ready) return;
  canvas.perception.update({
    initializeLightSources: true,
    initializeSounds: true,
    initializeVision: true,
    refreshLighting: true,
    refreshSounds: true,
    refreshOcclusion: true,
    refreshVision: true
  });
  if (reinitializeLights) reinitializeLightsSoon();
}

export function updateCurrentTokenElevation() {
  if (!globalThis.canvas?.ready) return;
  const controlled = canvas.tokens?.controlled ?? [];
  const token = controlled.find(t => t.document?.sight?.enabled) ?? controlled[0] ?? null;
  if (!token && !game.user?.isGM) return;
  const elevation = token ? token.losHeight ?? null : null;
  const vision = advancedVision();
  const changed = (elevation !== currentElevation && vision) || vision !== lastAdvancedVision;
  currentElevation = elevation;
  currentToken = token;
  lastAdvancedVision = vision;
  if (!changed) return;
  refreshDarknessRegions();
  schedulePerceptionUpdate();
}

export function testEdgeInclusion(wrapped, edge, ...rest) {
  const result = wrapped(edge, ...rest);
  const wall = edge?.object;
  if (!result || !wall || !advancedVision()) return result;
  const object = this?.config?.source?.object ?? this?.origin?.object ?? this?.object;
  if (!object) return result;
  const b = object.b ?? object.elevation ?? -Infinity;
  const t = object.t ?? object.elevation ?? Infinity;
  const { bottom, top } = getWallBounds(wall);
  return b >= bottom && t <= top;
}

function isInstance(object, cls) {
  return typeof cls === "function" && object instanceof cls;
}

export function sweepInitialize(wrapped, ...args) {
  const [origin, config = {}] = args;
  const object = config?.source?.object ?? origin?.object;
  let bottom = -Infinity, top = Infinity;
  if (object && origin?.b === undefined && origin?.t === undefined) {
    const P = globalThis.foundry?.canvas?.placeables ?? {};
    if (isInstance(object, P.Token)) {
      const eye = object.losHeight;
      bottom = config?.type === "move" ? object.document?.elevation : eye;
      top = eye;
    } else if (isInstance(object, P.AmbientLight) || isInstance(object, P.AmbientSound)) {
      const doc = object.document ?? {};
      // With no eye to follow, Wall Height 7.0.8 left the span unbounded, so the light passed every wall with a height.
      if (settingOr("advancedLighting") || doc.flags?.[DATA_SCOPE]?.advancedLighting === true || currentElevation === null) {
        bottom = doc.elevation ?? -Infinity;
        top = doc.flags?.levels?.rangeTop ?? doc.elevation ?? Infinity;
      } else {
        bottom = top = currentElevation;
      }
    }
  }
  if (object) {
    object.b = origin?.b ?? config?.b ?? bottom;
    object.t = origin?.t ?? config?.t ?? top;
  }
  return wrapped(...args);
}

export function sourceDataAtEye(wrapped, ...args) {
  const data = wrapped(...args);
  const eye = this.losHeight;
  if (data && Number.isFinite(eye)) data.elevation = eye;
  return data;
}

export function tokenOnUpdate(wrapped, ...args) {
  const result = wrapped(...args);
  const eye = this.losHeight;
  let changed = false;
  for (const origin of [this.vision?.los?.origin, this.light?.shape?.origin]) {
    if (!origin || (origin.b === eye && origin.t === eye)) continue;
    origin.b = eye;
    origin.t = eye;
    changed = true;
  }
  if (changed) schedulePerceptionUpdate();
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
  if (currentElevation !== null && advancedVision(wall.scene)) {
    const { bottom, top } = getWallBounds(wall);
    inRange = withinRange(currentElevation, bottom, top);
  }
  for (const mesh of wall.doorMeshes ?? []) {
    if (!inRange) { mesh.visible = false; hiddenMeshes.add(mesh); }
    else if (hiddenMeshes.delete(mesh)) mesh.visible = true;
  }
  return result && inRange;
}

export function doorMeshElevation(wrapped) {
  const { bottom } = getWallBounds(this.object?.document);
  return Number.isFinite(bottom) ? bottom + 0.001 : wrapped();
}

export function doorMeshSort(wrapped) {
  const { bottom } = getWallBounds(this.object?.document);
  return Number.isFinite(bottom) ? Infinity : wrapped();
}

export function labelText({ bottom, top }) {
  return `${Number.isFinite(top) ? top : "Inf"} / ${Number.isFinite(bottom) ? bottom : "-Inf"}`;
}

export function labelsShown({ bottom, top }) {
  return settingOr("wallLabels") !== false && advancedVision() && (Number.isFinite(top) || Number.isFinite(bottom));
}

export function uprightAngle(x0, y0, x1, y1) {
  let angle = Math.atan2(y1 - y0, x1 - x0) * 180 / Math.PI;
  while (angle > 90) angle -= 180;
  while (angle <= -90) angle += 180;
  return angle;
}

export function wallRefresh(wrapped, ...args) {
  const result = wrapped(...args);
  const line = this.line;
  if (!line) return result;
  const bounds = getWallBounds(this);
  let label = line.children?.find(c => c.name === LABEL_NAME);
  if (!labelsShown(bounds)) {
    if (label) { line.removeChild(label); label.destroy?.(); }
    return result;
  }
  if (!label) {
    const style = CONFIG.canvasTextStyle.clone();
    style.fontSize = style.fontSize * 2 / 3;
    label = new foundry.canvas.containers.PreciseText("", style);
    label.name = LABEL_NAME;
    label.anchor.set(0.5);
    label.interactiveChildren = false;
    line.addChild(label);
  }
  try { label.style.fill = this._getWallColor(); } catch { /* keep the last colour */ }
  label.text = labelText(bounds);
  const { x, y } = this.center;
  label.position.set(x, y);
  const [x0, y0, x1, y1] = this.coords;
  label.angle = uprightAngle(x0, y0, x1, y1);
  return result;
}

function refreshWalls() {
  for (const wall of globalThis.canvas?.walls?.placeables ?? []) {
    try { wall.refresh(); } catch (err) { log(`wall refresh: ${err?.message ?? err}`); }
  }
}

function controlledWalls() {
  const controlled = globalThis.canvas?.walls?.controlled ?? [];
  return controlled.length ? controlled : globalThis.canvas?.walls?.placeables ?? [];
}

function finiteOrNull(v) {
  return Number.isFinite(v) ? v : null;
}

export function makeApi() {
  return {
    provider: MODULE_ID,
    get _autoLosHeight() { return settingOr("autoTokenHeight"); },
    get _defaultTokenHeight() { return settingOr("defaultTokenHeight"); },
    get _losHeightMulti() { return settingOr("tokenHeightMultiplier"); },
    get _enableWallText() { return settingOr("wallLabels"); },
    get _isLevelsAutoCover() { return moduleActive("levelsautocover"); },
    get isLevels() { return moduleActive("levels"); },
    get currentTokenElevation() { return currentElevation; },
    get currentToken() { return currentToken; },
    get tokenElevation() { return currentToken?.document?.elevation ?? currentElevation; },
    cacheSettings() { schedulePerceptionUpdate(); },
    schedulePerceptionUpdate,
    updateCurrentTokenElevation,
    getWallBounds,
    async setWallBounds(bottom, top, walls = controlledWalls()) {
      const list = Array.isArray(walls) ? walls : walls ? [walls] : [];
      const updates = list.map(w => ({
        _id: w.document?.id ?? w.id,
        [`flags.${DATA_SCOPE}.top`]: finiteOrNull(top),
        [`flags.${DATA_SCOPE}.bottom`]: finiteOrNull(bottom)
      }));
      if (updates.length) await canvas.scene.updateEmbeddedDocuments("Wall", updates);
    },
    getSourceElevationBounds,
    getSourceElevationTop: doc => getSourceElevationBounds(doc).top,
    getSourceElevationBottom: doc => getSourceElevationBounds(doc).bottom,
    addBoundsToRays(rays, token) {
      if (!token) return rays;
      for (const ray of rays) {
        ray.A.b = token.document.elevation;
        ray.A.t = token.losHeight;
      }
      return rays;
    }
  };
}

function getSourceElevationBounds(doc) {
  if (isInstance(doc, globalThis.foundry?.documents?.TokenDocument)) {
    const bottom = doc.elevation;
    return { bottom, top: doc.object ? doc.object.losHeight : bottom };
  }
  const d = doc?.document ?? doc ?? {};
  return {
    bottom: d.elevation ?? -Infinity,
    top: d.flags?.levels?.rangeTop ?? d.elevation ?? Infinity
  };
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

function wrap([target, fn, type, options]) {
  try { return libWrapperCompat.register(MODULE_ID, target, fn, type, options); }
  catch (err) { log(`no ${target} to wrap: ${err?.message ?? err}`); return false; }
}

export function installHeights() {
  if (installed || wallHeightModuleActive() || !libWrapperCompat.isActive()) return false;
  const Token = globalThis.foundry?.canvas?.placeables?.Token;
  if (!Token) return false;
  const [edgeInclusion, ...rest] = WRAPPERS;
  if (!wrap(edgeInclusion)) return false;
  Object.defineProperty(Token.prototype, "losHeight", {
    get() { return eyeWithDepth(this, baseEyeGetter); },
    configurable: true
  });
  for (const wrapper of rest) wrap(wrapper);
  globalThis.WallHeight = makeApi();
  for (const hook of ["updateToken", "controlToken", "updateScene", "canvasReady"]) {
    Hooks.on(hook, () => updateCurrentTokenElevation());
  }
  Hooks.on("canvasInit", resetViewer);
  Hooks.on("updateScene", (scene, changes) => {
    if (scene === globalThis.canvas?.scene && heightsChanged(changes)) refreshWalls();
  });
  Hooks.on("updateWall", (doc, changes) => {
    if (!heightsChanged(changes)) return;
    schedulePerceptionUpdate(false);
    try { doc?.object?.refresh?.(); } catch (err) { log(`wall refresh: ${err?.message ?? err}`); }
  });
  Hooks.on("activateWallsLayer", refreshWalls);
  installed = true;
  return true;
}
