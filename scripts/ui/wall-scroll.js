// wall-scroll.js — change a wall's height from the canvas.
//
// On the walls layer, hover a wall and:
//   Shift + wheel        Wall Top up / down
//   Alt (Option) + wheel Wall Bottom up / down
// One step (1 scene unit) per wheel notch. If the hovered wall is one of
// the walls you have selected, all the selected walls change together, each
// from its own heights. The numbers on the wall follow at once; the
// change is saved a moment after the wheel stops (one save for the lot).
//
// No limit and back: a top with no limit, scrolled down, starts 10 units
// above the wall's bottom (or the floor). A bottom with no limit, scrolled
// up, starts at the floor; scrolled back down past the floor it has no limit
// again. Top never goes below bottom, nor bottom above top.
//
// Foundry passes wheel events to a layer only to rotate things, which walls
// can't, so a modified wheel there just zooms. This listens on the window
// before Foundry does, takes only the gestures above over a hovered wall the
// user may change, and leaves everything else to Foundry.

import { MODULE_ID } from "../host/const.js";
import { setting } from "../host/settings.js";
import { log } from "../host/log.js";
import { wallBounds, wallBoundsUpdate } from "../host/height-flags.js";
import { findLabel, labelText } from "./wall-label.js";
import { floorAt } from "../height-model/floor.js";
import { EPS } from "../core/geometry.js";

export const STEP = 1;
export const START_ABOVE = 10;
const NOTCH = 100;          // wheel delta (px) for one step; trackpads send many small ones
const SAVE_AFTER_MS = 350;  // quiet time before saving

const tidy = v => (Number.isFinite(v) ? Math.round(v * 1e4) / 1e4 : v);

// New { bottom, top } after `notches` steps (positive = up) on one end.
export function stepBounds({ bottom, top }, end, notches, floor = 0, step = STEP) {
  if (!notches) return { bottom, top };
  if (end === "top") {
    let t = top;
    if (!Number.isFinite(t)) {
      if (notches > 0) return { bottom, top };                // already no limit
      const base = Number.isFinite(bottom) ? Math.max(bottom, floor) : floor;
      t = base + START_ABOVE + (notches + 1) * step;          // the first notch only gives it a value
    } else t += notches * step;
    if (Number.isFinite(bottom)) t = Math.max(t, bottom);
    return { bottom, top: tidy(t) };
  }
  let b = bottom;
  if (!Number.isFinite(b)) {
    if (notches < 0) return { bottom, top };
    b = floor + (notches - 1) * step;                         // the first notch puts it on the floor
  } else {
    const from = b;
    b += notches * step;
    if (notches < 0 && from >= floor - EPS && b < floor - EPS) b = -Infinity;   // back to no limit
  }
  if (Number.isFinite(top) && Number.isFinite(b)) b = Math.min(b, top);
  return { bottom: tidy(b), top };
}

const pending = new Map();   // wall id -> { doc, wall, bounds }
let saveTimer = null, carry = 0;

function showLabel(wall, bounds) {
  const text = findLabel(wall);
  if (text) text.text = labelText(bounds);
}

export async function save() {
  clearTimeout(saveTimer); saveTimer = null;
  const byScene = new Map();
  for (const { doc, bounds } of pending.values()) {
    const scene = doc.parent;
    if (!scene) continue;
    if (!byScene.has(scene)) byScene.set(scene, []);
    byScene.get(scene).push({ _id: doc.id, ...wallBoundsUpdate(bounds.bottom, bounds.top) });
  }
  pending.clear();
  for (const [scene, updates] of byScene) {
    try { await scene.updateEmbeddedDocuments("Wall", updates); }
    catch (err) { console.warn(`${MODULE_ID} | saving wall heights failed:`, err); }
  }
}

// The window's wheel listener (capture). Returns true when it took the event.
export function onWheel(event) {
  if (!event || !(event.shiftKey || event.altKey) || event.ctrlKey || event.metaKey) return false;
  if (!setting("scrollHeights")) return false;
  const cv = globalThis.canvas;
  if (!cv?.ready || !cv.walls?.active) return false;
  const view = cv.app?.view ?? cv.app?.canvas;
  if (event.target !== view && event.target?.id !== "board") return false;
  const hover = cv.walls.hover;
  if (!hover?.document) return false;
  const walls = (hover.controlled ? cv.walls.controlled : [hover])
    .filter(w => w?.document?.canUserModify?.(game.user, "update"));
  if (!walls.length) return false;
  event.preventDefault();
  event.stopImmediatePropagation();
  // Shift turns a mouse wheel sideways on some systems: take whichever moved.
  let delta = Math.abs(event.deltaY) >= Math.abs(event.deltaX) ? event.deltaY : event.deltaX;
  if (event.deltaMode === 1) delta *= 33; else if (event.deltaMode === 2) delta *= NOTCH * 3;
  carry += delta;
  const notches = -Math.trunc(carry / NOTCH);   // wheel up (negative delta) raises
  if (!notches) return true;
  carry -= -notches * NOTCH;
  const end = event.altKey ? "bottom" : "top";
  const floor = floorAt();
  for (const wall of walls) {
    const doc = wall.document;
    const from = pending.get(doc.id)?.bounds ?? wallBounds(doc);
    const bounds = stepBounds(from, end, notches, floor);
    pending.set(doc.id, { doc, wall, bounds });
    showLabel(wall, bounds);
  }
  log(`wall heights: ${end} ${notches > 0 ? "+" : ""}${notches} on ${walls.length} wall(s)`);
  clearTimeout(saveTimer);
  saveTimer = setTimeout(save, SAVE_AFTER_MS);
  return true;
}

export function installWallScroll() {
  globalThis.window?.addEventListener?.("wheel", onWheel, { capture: true, passive: false });
  Hooks.on("canvasTearDown", () => { if (pending.size) save(); carry = 0; });
}
