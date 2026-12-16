// compat/wall-height.js — the only file that touches Wall Height's flags,
// globals or settings. Copied from Slow Doors 1.44.11 (same rules).
//
// Checked against Wall Height's source at tag 7.0.8 (the release running on
// V14 14.367; its scripts are identical to the 4.1.2 main branch):
//   - bounds live at flags["wall-height"].top / .bottom; null means no limit
//   - public helper: globalThis.WallHeight.getWallBounds(wall) -> { top, bottom }
//   - Token#losHeight = elevation + token height; Wall Height's token height
//     is "where the eyes of that creature are", so the eye is also the top
//   - ClockwiseSweepPolygon#initialize WRAPPER sets object.b / object.t on
//     config.source.object ?? origin.object (a token's sight: both losHeight;
//     its movement: elevation .. losHeight)
//   - ClockwiseSweepPolygon#_testEdgeInclusion WRAPPER keeps a wall when
//     b >= bottom && t <= top, and leaves edges with no edge.object alone
//   - all of it only while the scene's flags["wall-height"].advancedVision
//     (default true)

//
// Since 0.7 the same rules also come from this module's own heights.js when
// Wall Height isn't active: same flags, same globalThis.WallHeight helpers.

import { builtInActive } from "../heights.js";

const WALL_HEIGHT_ID = "wall-height";

// Whether walls have heights here: Wall Height itself, or the built-in copy.
export function isActive() {
  return game.modules.get(WALL_HEIGHT_ID)?.active === true || builtInActive();
}

// { bottom, top } for a WallDocument, as Wall Height sees it.
export function getBounds(wallDoc) {
  const helper = globalThis.WallHeight?.getWallBounds;
  const raw = typeof helper === "function"
    ? helper.call(globalThis.WallHeight, wallDoc)
    : wallDoc.flags?.[WALL_HEIGHT_ID] ?? {};
  return {
    bottom: Number.isFinite(raw?.bottom) ? raw.bottom : -Infinity,
    top: Number.isFinite(raw?.top) ? raw.top : Infinity
  };
}

// Update data for a Wall in Wall Height's format (non-finite -> null = no limit).
export function boundsData(bottom, top) {
  return {
    [`flags.${WALL_HEIGHT_ID}.bottom`]: Number.isFinite(bottom) ? bottom : null,
    [`flags.${WALL_HEIGHT_ID}.top`]: Number.isFinite(top) ? top : null
  };
}

// Whether Wall Height is doing height-aware sight in this scene.
export function heightsApply(scene = globalThis.canvas?.scene) {
  if (!isActive()) return false;
  return scene?.flags?.[WALL_HEIGHT_ID]?.advancedVision ?? true;
}

// The object Wall Height reads a sweep's heights from.
export function sourceObject(poly) {
  return poly?.config?.source?.object ?? poly?.origin?.object ?? poly?.object ?? null;
}

// The sweep's source span { b, t }, as Wall Height reads it in its
// _testEdgeInclusion wrapper; null with no object.
export function sourceSpan(poly) {
  const object = sourceObject(poly);
  if (!object) return null;
  const e = object?.elevation ?? object?.document?.elevation;
  const b = object.b ?? e ?? -Infinity;
  const t = object.t ?? e ?? Infinity;
  return { b: Number(b), t: Number(t) };
}

// Whether an edge spanning [bottom, top] stops this sweep (Wall Height's test).
export function blocksSpan(span, bottom, top) {
  return span.b >= bottom && span.t <= top;
}

// A token's eye level (Wall Height's Token#losHeight), or null.
export function eyeOf(token) {
  const v = Number(token?.losHeight);
  return Number.isFinite(v) ? v : null;
}

// A token's top for line-of-sight tests. Wall Height has no separate top:
// its token height is the eye, so this is losHeight too.
export function topOf(token) {
  return eyeOf(token);
}

// Whether Wall Height writes "top / bottom" on walls (its world setting
// "enableWallText", cached as WallHeight._enableWallText).
export function labelsOn() {
  const cached = globalThis.WallHeight?._enableWallText;
  if (typeof cached === "boolean") return cached;
  try { return game.settings.get(WALL_HEIGHT_ID, "enableWallText") === true; } catch { return false; }
}

// Wall Height's label: its PreciseText child of wall.line, named
// "wall-height-text", reading "top / bottom" ("Inf" / "-Inf" for no limit),
// at 2/3 of the canvas text size in the wall's colour, along the wall.
export const LABEL_NAME = "wall-height-text";
export function labelText({ bottom, top }) {
  return `${Number.isFinite(top) ? top : "Inf"} / ${Number.isFinite(bottom) ? bottom : "-Inf"}`;
}

// Wall Height redraws a wall's numbers after a change only while the walls
// layer is active (`if (canvas.walls.active) wall.object.refresh()`), so a
// height changed from a wall's open window on another layer left them stale.
// Here: after a height change on any other layer, the wall is refreshed if
// it carries Wall Height's label (its refresh wrapper rewrites the text).
export function heightsChanged(changes) {
  const f = changes?.flags?.[WALL_HEIGHT_ID];
  if (f && typeof f === "object") return true;
  return Object.keys(changes ?? {}).some(k => k.startsWith(`flags.${WALL_HEIGHT_ID}`) || k.startsWith(`flags.-=${WALL_HEIGHT_ID}`));
}
export function refreshLabelAfter(wallDoc, changes) {
  if (!isActive() || globalThis.canvas?.walls?.active || !heightsChanged(changes)) return false;
  const wall = wallDoc?.object;
  if (!wall?.line?.children?.some?.(c => c.name === LABEL_NAME) || typeof wall.refresh !== "function") return false;
  try { wall.refresh(); return true; } catch { return false; }
}
