// core/strips.js — a viewer's shadow strips as flat quads.

import { segmentDistance } from "../../node_modules/panel-kit/lib/segment.js";
import { EPS, stripQuad } from "./geometry.js";

// The strips as flat quads, each cut short where it runs past everything the
// viewer can see (`reach` px from the eye).
export function stripQuads(info, minStrip = 0) {
  const out = [];
  for (const w of info.walls) {
    const v = w.vantage ?? info.o;   // where the viewer leans to for this wall (lean.js)
    const d = segmentDistance(v, w.a, w.b);
    if (!(d > EPS)) continue;
    const kMax = (info.reach + Math.hypot(v.x - info.o.x, v.y - info.o.y)) / d;
    if (w.kNear >= kMax) continue;
    const kFar = Math.min(w.kFar, kMax * 1.01);
    if (minStrip > 0 && d * (kFar - w.kNear) < minStrip) continue;   // thinner than the quality's detail
    out.push(stripQuad(v, w.a, w.b, w.kNear, kFar));
  }
  return out;
}

// Whether a strip (flat [x, y, ...], convex) reaches over any of a rectangle; edges that only meet don't count.
export function overlapsRect(flat, { x, y, width, height }) {
  const corners = [x, y, x + width, y, x + width, y + height, x, y + height];
  const span = (points, nx, ny) => {
    let lo = Infinity, hi = -Infinity;
    for (let i = 0; i < points.length; i += 2) {
      const d = points[i] * nx + points[i + 1] * ny;
      lo = Math.min(lo, d); hi = Math.max(hi, d);
    }
    return { lo, hi };
  };
  const apart = (nx, ny) => {
    const s = span(flat, nx, ny), r = span(corners, nx, ny);
    return s.hi <= r.lo || r.hi <= s.lo;
  };
  if (apart(1, 0) || apart(0, 1)) return false;
  for (let i = 0, j = flat.length - 2; i < flat.length; j = i, i += 2) {
    if (apart(flat[i + 1] - flat[j + 1], flat[j] - flat[i])) return false;
  }
  return true;
}
