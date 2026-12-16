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

// One lean point per eye (0.6.5). A head leans to one place and sees every
// wall from there, so walls that meet at a corner line up. The point blends
// the lean toward each low wall in range: each wall's own (faded) lean,
// weighted by the square of its fade, so the nearest walls lead and the
// point moves smoothly as the token walks. Walls on opposite sides pull
// against each other (a token between two low walls leans to neither).
// segs: [{ a, b }] the low walls that lean counts for.
export function eyeLeanPoint(o, segs, reach) {
  if (!(reach > 0) || !segs?.length) return { x: o.x, y: o.y };
  let sx = 0, sy = 0, sw = 0;
  for (const { a, b } of segs) {
    const f = leanFade(segmentDistance(o, a, b));
    if (!(f > 0)) continue;
    const p = leanPoint(o, a, b, reach * f);
    const w = f * f;
    sx += w * (p.x - o.x); sy += w * (p.y - o.y); sw += w;
  }
  if (!(sw > 0)) return { x: o.x, y: o.y };
  return { x: o.x + sx / sw, y: o.y + sy / sw };
}

// The eye's lean point as seen by wall a-b: the same point, unless the lean
// would put it past that wall (a wall through the token's own square), when
// it stops 1 px short of the wall along the way.
export function vantageFor(o, v, a, b) {
  const t = crossingShare(o, v, a, b);
  if (t === null) return v;
  const len = Math.hypot(v.x - o.x, v.y - o.y);
  const s = len > 0 ? Math.max(0, t - 1 / len) : 0;
  return { x: o.x + (v.x - o.x) * s, y: o.y + (v.y - o.y) * s };
}

// Where along o→v (0..1) it crosses segment a-b, or null.
function crossingShare(o, v, a, b) {
  const rx = v.x - o.x, ry = v.y - o.y, sx = b.x - a.x, sy = b.y - a.y;
  const den = rx * sy - ry * sx;
  if (Math.abs(den) < 1e-12) return null;
  const qx = a.x - o.x, qy = a.y - o.y;
  const t = (qx * sy - qy * sx) / den, u = (qx * ry - qy * rx) / den;
  return t > 0 && t <= 1 && u >= 0 && u <= 1 ? t : null;
}
