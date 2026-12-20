// lean.js — leaning over low walls.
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

import { settingOr, DEFAULT_RANGE } from "./settings.js";
import { segmentDistance } from "./core/geometry.js";
import { leanFade, leanToward } from "./core/lean.js";

// Lean Range (world, scene units): the lean fades out with the distance to
// the wall, full at the wall, none at this distance (smoothly at both ends).
// 0: no fade.
function leanRange() {
  const v = settingOr("leanRange");
  return v >= 0 ? v : DEFAULT_RANGE;
}

function pxPerUnit() {
  const d = globalThis.canvas?.dimensions;
  return d?.size && d?.distance ? d.size / d.distance : 0;
}

// How far (px) a token leans from its centre.
export function leanReach(token) {
  if (!settingOr("lean") || !token) return 0;
  const w = Number(token.w ?? token.width), h = Number(token.h ?? token.height);
  const half = Math.min(Number.isFinite(w) ? w : 0, Number.isFinite(h) ? h : 0) / 2;
  if (!(half > 0)) return 0;
  return Math.max(0, half - settingOr("leanInset") * pxPerUnit());
}

// A token's lean at the current settings, for core/lean.js: { reach, rangePx }.
export function leanOf(token) {
  return { reach: leanReach(token), rangePx: leanRange() * pxPerUnit() };
}

// Where a vision source looks over segment a-b from.
export function vantage(visionSource, a, b) {
  const los = visionSource?.los;
  const o = los?.origin ?? { x: visionSource?.x, y: visionSource?.y };
  const { reach, rangePx } = leanOf(visionSource?.object);
  return leanToward(o, a, b, reach, rangePx);
}

// How much of the lean a vision source has at wall a-b: 0..1 (1 = the full
// lean, at the wall; 0 with Lean off, for a token with no width, or at
// Lean Range and beyond). For other modules (Wall Murals' eye size) to fade
// exactly as Wall Profile's lean does.
export function leanShare(visionSource, a, b) {
  if (!settingOr("lean")) return 0;
  const o = visionSource?.los?.origin ?? { x: visionSource?.x, y: visionSource?.y };
  if (!Number.isFinite(o.x) || !Number.isFinite(o.y) || !a || !b) return 0;
  return leanFade(segmentDistance(o, a, b), leanRange() * pxPerUnit());
}

// The lean's settings, in scene units: { on, inset, range } (range 0 = no fade).
export function leanSettings() {
  return { on: settingOr("lean"), inset: settingOr("leanInset"), range: leanRange() };
}
