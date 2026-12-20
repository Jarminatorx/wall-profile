// core/strips.js — a viewer's shadow strips as flat quads.

import { EPS, stripQuad, segmentDistance } from "./geometry.js";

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
    const q = stripQuad(v, w.a, w.b, w.kNear, kFar);
    // How far from the token's centre the strip starts (sector culling):
    // the nearest point of its outline (the centre is never inside it).
    let near = Infinity;
    for (let i = 0; i < 8; i += 2) {
      const j = (i + 2) % 8;
      near = Math.min(near, segmentDistance(info.o, { x: q[i], y: q[i + 1] }, { x: q[j], y: q[j + 1] }));
    }
    q.near = near;
    out.push(q);
  }
  return out;
}

// Whether (x, y) is inside the flat polygon (even-odd).
export function insideFlat(flat, x, y) {
  let c = false;
  for (let i = 0, j = flat.length - 2; i < flat.length; j = i, i += 2) {
    const yi = flat[i + 1], yj = flat[j + 1];
    if ((yi > y) !== (yj > y) && x < (flat[j] - flat[i]) * (y - yi) / (yj - yi) + flat[i]) c = !c;
  }
  return c;
}
