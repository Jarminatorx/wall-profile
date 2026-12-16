// lean.js — leaning over low walls (0.6).
//
// Foundry sees from the token's centre. Someone standing at a waist-high
// wall leans over it, so for each low wall (one below the eye) the shadow
// strip behind it, and whether a token is hidden behind it, are worked out
// from the point of the token's footprint nearest that wall: the centre
// moved toward the wall by half the token's width, less Lean Inset (world
// setting, 0.5 ft by default, so a token right at the wall still keeps a
// small wedge of shadow). The lean fades with the distance to the wall
// (Lean Range, 20 ft): far from a wall the strip is as from the centre.
// Raised walls (seeing under) and Foundry's own
// line of sight still use the centre.

import { setting } from "./const.js";
import { leanPoint, segmentDistance } from "./geometry.js";

export const DEFAULT_INSET = 0.5;
export const DEFAULT_RANGE = 20;

// Lean Range (world, scene units): the lean fades out with the distance to
// the wall, full at the wall, none at this distance (smoothly at both ends).
// 0: no fade.
export function leanRange() {
  const v = Number(setting("leanRange") ?? NaN);
  return Number.isFinite(v) && v >= 0 ? v : DEFAULT_RANGE;
}

function pxPerUnit() {
  const d = globalThis.canvas?.dimensions;
  return d?.size && d?.distance ? d.size / d.distance : 0;
}

// The share of the lean at distance d (px) from the wall: 1 at the wall,
// 0 at Lean Range, smoothstep between.
export function leanFade(d) {
  const range = leanRange() * pxPerUnit();
  if (!(range > 0)) return 1;
  const s = Math.min(Math.max(1 - d / range, 0), 1);
  return s * s * (3 - 2 * s);
}

// Where a viewer at o leans to over wall a-b, with the fade.
export function leanToward(o, a, b, reach) {
  if (!(reach > 0)) return { x: o.x, y: o.y };
  return leanPoint(o, a, b, reach * leanFade(segmentDistance(o, a, b)));
}

export function leanOn() {
  return setting("lean") !== false;
}

export function leanInset() {
  const v = Number(setting("leanInset") ?? NaN);
  return Number.isFinite(v) ? v : DEFAULT_INSET;
}

// How far (px) a token leans from its centre.
export function leanReach(token) {
  if (!leanOn() || !token) return 0;
  const w = Number(token.w ?? token.width), h = Number(token.h ?? token.height);
  const half = Math.min(Number.isFinite(w) ? w : 0, Number.isFinite(h) ? h : 0) / 2;
  if (!(half > 0)) return 0;
  return Math.max(0, half - leanInset() * pxPerUnit());
}

// Where a vision source looks over segment a-b from.
export function vantage(visionSource, a, b) {
  const los = visionSource?.los;
  const o = los?.origin ?? { x: visionSource?.x, y: visionSource?.y };
  return leanToward(o, a, b, leanReach(visionSource?.object));
}

// How much of the lean a vision source has at wall a-b: 0..1 (1 = the full
// lean, at the wall; 0 with Lean off, for a token with no width, or at
// Lean Range and beyond). For other modules (Wall Murals' eye size) to fade
// exactly as Wall Profile's lean does.
export function leanShare(visionSource, a, b) {
  if (!leanOn()) return 0;
  const o = visionSource?.los?.origin ?? { x: visionSource?.x, y: visionSource?.y };
  if (!Number.isFinite(o.x) || !Number.isFinite(o.y) || !a || !b) return 0;
  return leanFade(segmentDistance(o, a, b));
}

// The lean's settings, in scene units: { on, inset, range } (range 0 = no fade).
export function leanSettings() {
  return { on: leanOn(), inset: leanInset(), range: leanRange() };
}
