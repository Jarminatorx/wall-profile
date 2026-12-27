// core/lean.js — the lean's math. `reach`: how far (px) a token leans from
// its centre. `rangePx`: the distance (px) at which the lean has faded to
// nothing; 0 for no fade.

import { leanFade } from "../../node_modules/panel-kit/lib/lean.js";
import { segmentDistance } from "../../node_modules/panel-kit/lib/segment.js";
import { leanPoint, crossShare, pastStartToEnd } from "./geometry.js";

// Where a viewer at o leans to over wall a-b, with the fade.
export function leanToward(o, a, b, reach, rangePx) {
  if (!(reach > 0)) return { x: o.x, y: o.y };
  return leanPoint(o, a, b, reach * leanFade(segmentDistance(o, a, b), rangePx));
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
