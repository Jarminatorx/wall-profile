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

// One lean point per eye. A head leans to one place and sees every wall
// from there, so walls that meet at a corner line up. Each low wall in range
// pulls straight toward its own line (its normal, where its nearest point
// would pull sideways near a neighbour's end), weighted by the square of its
// fade, so nearer walls lead. The distance comes from the nearest wall alone,
// times how well the pulls agree: walls on one straight line agree fully, so
// walking along them changes nothing; walls on opposite sides cancel.
// segs: [{ a, b }] the low walls that lean counts for.
export function eyeLeanPoint(o, segs, reach, rangePx) {
  if (!(reach > 0) || !segs?.length) return { x: o.x, y: o.y };
  let nx = 0, ny = 0, sw = 0, nearest = 0, closest = Infinity;
  for (const { a, b } of segs) {
    const d = segmentDistance(o, a, b);
    const f = leanFade(d, rangePx);
    if (!(f > 0)) continue;
    closest = Math.min(closest, d);
    const dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy);
    if (!(len > 0)) continue;
    let px = -dy / len, py = dx / len;
    const side = (a.x - o.x) * px + (a.y - o.y) * py;
    if (Math.abs(side) < 1e-9) continue;   // on the wall's own line: no side to lean to
    if (side < 0) { px = -px; py = -py; }
    const w = f * f;
    nx += w * px; ny += w * py; sw += w;
    nearest = Math.max(nearest, f);
  }
  const pull = Math.hypot(nx, ny);
  const agree = sw > 0 ? pull / sw : 0;
  if (!(agree > 1e-6)) return { x: o.x, y: o.y };
  // Capped at the nearest wall: an eye crossing a wall leans less and less,
  // then grows back on the far side, where an uncapped lean would jump across.
  const k = Math.min(reach * nearest * agree, closest) / pull;
  return { x: o.x + nx * k, y: o.y + ny * k };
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
