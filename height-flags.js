// height-flags.js — every height this module stores, under flags["wall-profile"].
//   Wall:                top, bottom (null: no limit)
//   Token:               tokenHeight (null or 0: automatic)
//   AmbientLight, Sound: rangeTop, advancedLighting
//   Scene:               advancedVision (unset: on)

import { MODULE_ID } from "./const.js";

export const SCOPE = MODULE_ID;

// The form field name for one key, as the height fields in each window use it.
export function field(key) {
  return `flags.${SCOPE}.${key}`;
}

function own(docOrObject) {
  return (docOrObject?.document ?? docOrObject)?.flags?.[SCOPE] ?? {};
}

const finiteOr = (v, none) => (Number.isFinite(v) ? v : none);
const finiteOrNull = v => finiteOr(v, null);

// A Wall placeable or WallDocument: { bottom, top }, ±Infinity for no limit.
export function wallBounds(wall) {
  const f = own(wall);
  return { bottom: finiteOr(f.bottom, -Infinity), top: finiteOr(f.top, Infinity) };
}

// Update data for WallDocument#update.
export function wallBoundsUpdate(bottom, top) {
  return { [field("bottom")]: finiteOrNull(bottom), [field("top")]: finiteOrNull(top) };
}

export function tokenHeightUpdate(height) {
  return { [field("tokenHeight")]: Number.isFinite(height) && height !== 0 ? height : null };
}

// The token's own height above its elevation, or null for automatic.
export function tokenHeight(token) {
  const h = own(token).tokenHeight;
  return Number.isFinite(h) && h !== 0 ? h : null;
}

// A light's or sound's top, or null when it has none.
export function lightRangeTop(source) {
  return finiteOrNull(own(source).rangeTop);
}

export function advancedLighting(source) {
  return own(source).advancedLighting === true;
}

// The scene's Advanced Vision: heights apply unless it is switched off.
export function heightsOn(scene = globalThis.canvas?.scene) {
  return own(scene).advancedVision ?? true;
}

// Whether a document update touches these flags (set or removed).
export function heightsChanged(changes) {
  const f = changes?.flags;
  if ((f?.[SCOPE] && typeof f[SCOPE] === "object") || f?.[`-=${SCOPE}`] !== undefined) return true;
  return Object.keys(changes ?? {}).some(k => k.startsWith(`flags.${SCOPE}`) || k.startsWith(`flags.-=${SCOPE}`));
}
