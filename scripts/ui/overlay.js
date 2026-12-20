// overlay.js — the outline view (client setting "Show Height Outlines").
//
// For each token shown: its shadow strips (orange outlines) and the walls it
// sees under, at the line they were pushed out to (cyan). Drawn on the
// interface layer, above everything, redrawn with each sight refresh. Seeing
// it changes nothing.
//
// "My tokens": the tokens you control (their vision is already worked out).
// "Every token" (GM): every token with sight on the canvas, to check
// what each player sees. A token that isn't seeing for you right now gets a
// private copy of its vision worked out here (never added to the canvas, so
// it changes nothing anyone sees), kept until the token, a wall or a door
// moves. Other tokens' outlines are drawn fainter than your own.

import { errorOnce } from "../host/const.js";
import { settingOr } from "../host/settings.js";
import { sourceInfo } from "../vision/shadow-strips.js";
import { stripQuads } from "../core/strips.js";
import { eye } from "../height-model/eye.js";
import { pushedEdges } from "../height-model/sweeps.js";
import { edgeEpoch } from "../height-model/registry.js";

const COLORS = { strip: 0xff9a2e, pushed: 0x31d8ff };
let gfx = null;

// "off" | "controlled" | "all".
export function outlineMode() {
  const v = settingOr("outlines");
  return v === "all" && !game.user.isGM ? "controlled" : v;
}

function graphics() {
  const parent = globalThis.canvas?.interface;
  if (!parent || !globalThis.PIXI?.Graphics) return null;
  if (!gfx || gfx.destroyed || gfx.parent !== parent) {
    gfx = new PIXI.Graphics();
    gfx.eventMode = "none";
    parent.addChild(gfx);
  }
  return gfx;
}

export function clearOverlay() {
  if (gfx && !gfx.destroyed) gfx.clear();
}

// Private vision for tokens not seeing for this client: token id -> { source, key }.
const privateSources = new Map();
let wallGeneration = 0;
export function wallsChanged() { wallGeneration++; }

export function dropPrivateSources() {
  for (const { source } of privateSources.values()) source.destroy();
  privateSources.clear();
}

function privateSourceFor(token) {
  const c = token.center ?? { x: token.x, y: token.y };
  const key = `${c.x},${c.y},${eye(token)},${token.document?.elevation},${token.document?.rotation},${wallGeneration},${edgeEpoch()}`;
  const held = privateSources.get(token.id);
  if (held?.key === key) return held.source;
  held?.source.destroy();
  privateSources.delete(token.id);
  const Cls = globalThis.CONFIG?.Canvas?.visionSourceClass;
  if (typeof Cls !== "function" || typeof token._getVisionSourceData !== "function") return null;
  try {
    const source = new Cls({ sourceId: `${token.sourceId ?? token.id}.wp-outline`, object: token });
    source.initialize(token._getVisionSourceData());   // never add()ed: not part of anyone's vision
    privateSources.set(token.id, { source, key });
    return source;
  } catch (err) { errorOnce("overlay.vision", `Show Height Outlines: no vision for ${token.name}; it gets no outline`, err); return null; }
}

// [source, own] for each token to outline.
function sourcesToOutline(mode) {
  const out = [], seen = new Set();
  const active = canvas.effects?.visionSources;
  for (const source of active?.values?.() ?? active ?? []) {
    const token = source?.object;
    if (!token?.controlled) continue;
    out.push([source, true]); seen.add(token.id);
  }
  if (mode !== "all") return out;
  const keep = new Set();
  for (const token of canvas.tokens?.placeables ?? []) {
    if (seen.has(token.id) || !token.document?.sight?.enabled || token.visible === false) continue;
    const live = token.vision?.los ? token.vision : null;
    const source = live ?? privateSourceFor(token);
    if (!live) keep.add(token.id);
    if (source?.los) out.push([source, false]);
  }
  for (const id of [...privateSources.keys()]) if (!keep.has(id)) { privateSources.get(id).source.destroy(); privateSources.delete(id); }
  return out;
}

export function drawOverlay() {
  const mode = outlineMode();
  if (mode === "off") { clearOverlay(); dropPrivateSources(); return; }
  if (mode !== "all" && privateSources.size) dropPrivateSources();
  const g = graphics();
  if (!g) return;
  g.clear();
  const width = 2 / (canvas.stage?.scale?.x || 1);   // about 2 screen px at any zoom
  for (const [source, own] of sourcesToOutline(mode)) {
    const alpha = own ? 1 : 0.5;
    const info = sourceInfo(source);
    if (info) {
      g.lineStyle(width, COLORS.strip, 0.9 * alpha);
      for (const q of stripQuads(info)) g.drawPolygon(q);
    }
    g.lineStyle(width * 1.5, COLORS.pushed, 0.95 * alpha);
    for (const e of pushedEdges(source.los).keys()) {
      g.moveTo(e.a.x, e.a.y); g.lineTo(e.b.x, e.b.y);
    }
  }
}

// Redraw after every sight refresh while on; clear when switched off.
export function installOverlay() {
  Hooks.on("sightRefresh", drawOverlay);
  Hooks.on("canvasPan", () => { if (outlineMode() !== "off") drawOverlay(); });   // keep line width steady while zooming
  for (const hook of ["createWall", "updateWall", "deleteWall", "updateScene"]) Hooks.on(hook, wallsChanged);
  Hooks.on("canvasTearDown", () => { dropPrivateSources(); gfx = null; });
}
