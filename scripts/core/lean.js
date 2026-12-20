// core/lean.js — the lean's math. `reach`: how far (px) a token leans from
// its centre. `rangePx`: the distance (px) at which the lean has faded to
// nothing; 0 for no fade.

import { leanPoint, segmentDistance, crossShare, pastStartToEnd } from "./geometry.js";

// The share of the lean at distance d (px) from the wall: 1 at the wall,
// 0 at rangePx, smoothstep between.
export function leanFade(d, rangePx) {
  if (!(rangePx > 0)) return 1;
  const s = Math.min(Math.max(1 - d / rangePx, 0), 1);
  return s * s * (3 - 2 * s);
}

// Where a viewer at o leans to over wall a-b, with the fade.
export function leanToward(o, a, b, reach, rangePx) {
  if (!(reach > 0)) return { x: o.x, y: o.y };
  return leanPoint(o, a, b, reach * leanFade(segmentDistance(o, a, b), rangePx));
}

// One lean point per eye. A head leans to one place and sees every
// wall from there, so walls that meet at a corner line up. The point blends
// the lean toward each low wall in range: each wall's own (faded) lean,
// weighted by the square of its fade, so the nearest walls lead and the
// point moves smoothly as the token walks. Walls on opposite sides pull
// against each other (a token between two low walls leans to neither).
// segs: [{ a, b }] the low walls that lean counts for.
export function eyeLeanPoint(o, segs, reach, rangePx) {
  if (!(reach > 0) || !segs?.length) return { x: o.x, y: o.y };
  let sx = 0, sy = 0, sw = 0;
  for (const { a, b } of segs) {
    const f = leanFade(segmentDistance(o, a, b), rangePx);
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
  const t = crossShare(o, v, a, b, pastStartToEnd);
  if (t === null) return v;
  const len = Math.hypot(v.x - o.x, v.y - o.y);
  const s = len > 0 ? Math.max(0, t - 1 / len) : 0;
  return { x: o.x + (v.x - o.x) * s, y: o.y + (v.y - o.y) * s };
}
