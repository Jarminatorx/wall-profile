// core/geometry.js — pure plane geometry for height-aware sight. No Foundry here.
//
// A viewer's eye at height `eye` looks past a wall edge at height `h` (the
// wall's bottom when looking under it, its top when looking over it). That
// line of sight reaches the floor at k times the wall's horizontal distance:
//   k = (eye - floor) / (eye - h)
// so the wall's line "pushed away from the viewer by k" is its image under
// scaling about the viewer's position by k (each point keeps its bearing).

export const EPS = 1e-6;

// The push factor, or null when the line of sight past `h` never comes down
// to the floor beyond: eye not above h, or h not above the floor.
export function pushFactor(eye, floor, h) {
  if (!Number.isFinite(eye) || !Number.isFinite(floor) || !Number.isFinite(h)) return null;
  if (!(eye - h > EPS) || !(h - floor > EPS)) return null;
  return (eye - floor) / (eye - h);
}

// A point pushed away from `o` by k.
export function pushPoint(o, p, k) {
  return { x: o.x + (p.x - o.x) * k, y: o.y + (p.y - o.y) * k };
}

// The point of segment a-b nearest `o`, as a share of a->b (0..1).
function nearestShare(o, a, b) {
  const dx = b.x - a.x, dy = b.y - a.y;
  const L2 = dx * dx + dy * dy;
  const t = L2 > 0 ? ((o.x - a.x) * dx + (o.y - a.y) * dy) / L2 : 0;
  return Math.min(Math.max(t, 0), 1);
}

// Distance from `o` to the segment a-b.
export function segmentDistance(o, a, b) {
  const t = nearestShare(o, a, b);
  return Math.hypot(a.x + (b.x - a.x) * t - o.x, a.y + (b.y - a.y) * t - o.y);
}

// The farthest any point of `rect` ({ x, y, width, height }) is from `o`.
export function farthestCorner(o, rect) {
  const xs = [rect.x, rect.x + rect.width], ys = [rect.y, rect.y + rect.height];
  let best = 0;
  for (const x of xs) for (const y of ys) best = Math.max(best, Math.hypot(x - o.x, y - o.y));
  return best;
}

// A wall lower than the eye hides the floor just behind it. Seen from an
// eye above its top, the floor is hidden from where the line of sight under
// its bottom meets the floor (the wall itself, for a wall standing on the
// floor) out to where the line over its top does: { kNear, kFar }, push
// factors as above. null when the eye isn't above the top, or the wall's top
// isn't above the floor.
export function shadowBand(eye, floor, bottom, top) {
  const kFar = pushFactor(eye, floor, top);
  if (kFar === null) return null;
  const kNear = Number.isFinite(bottom) && bottom - floor > EPS ? pushFactor(eye, floor, bottom) : 1;
  if (kNear === null || !(kFar - kNear > EPS)) return null;
  return { kNear, kFar };
}

// The strip behind segment a-b as a flat [x0, y0, x1, y1, ...] quad: the
// segment pushed by kNear and by kFar.
export function stripQuad(o, a, b, kNear, kFar) {
  const an = pushPoint(o, a, kNear), bn = pushPoint(o, b, kNear), bf = pushPoint(o, b, kFar), af = pushPoint(o, a, kFar);
  return [an.x, an.y, bn.x, bn.y, bf.x, bf.y, af.x, af.y];
}

// Endpoint rules for crossShare: which shares of o->p count as a crossing.
export const strictlyBetween = t => t > EPS && t < 1 - EPS;
export const pastStartToEnd = t => t > 0 && t <= 1;

// Where on o->p the segment a-b is crossed, as a share of o->p, or null.
export function crossShare(o, p, a, b, onPath = strictlyBetween) {
  const rx = p.x - o.x, ry = p.y - o.y, sx = b.x - a.x, sy = b.y - a.y;
  const den = rx * sy - ry * sx;
  if (Math.abs(den) < 1e-12) return null;
  const qx = a.x - o.x, qy = a.y - o.y;
  const t = (qx * sy - qy * sx) / den, u = (qx * ry - qy * rx) / den;
  return onPath(t) && u >= 0 && u <= 1 ? t : null;
}

// Whether something spanning heights [lo, hi] at p is hidden from an eye at
// o by a wall { a, b, bottom, top }: the wall sits at share s of the way,
// so a line of sight passing its bottom is at eye + (bottom - eye) / s by
// the time it reaches p, and one passing its top at eye + (top - eye) / s.
// Hidden when the whole span lies between those two lines. One rule for a
// wall below the eye (looking over it), above it (looking under a raised
// partition at something floating behind it) or around it.
export function hiddenBehind(o, eye, wall, p, lo, hi) {
  const s = crossShare(o, p, wall.a, wall.b);
  if (s === null) return false;
  const under = Number.isFinite(wall.bottom) ? eye + (wall.bottom - eye) / s : -Infinity;
  const over = Number.isFinite(wall.top) ? eye + (wall.top - eye) / s : Infinity;
  return hi <= over && lo >= under;
}

// Lean: the point a viewer at o leans to when looking over the low
// wall a-b: toward the wall's nearest point, by up to `reach` px, never
// closer than 1 px to it (so the strip seen from there keeps its shape).
export function leanPoint(o, a, b, reach) {
  if (!(reach > 0)) return { x: o.x, y: o.y };
  const t = nearestShare(o, a, b);
  const cx = a.x + (b.x - a.x) * t - o.x, cy = a.y + (b.y - a.y) * t - o.y, d = Math.hypot(cx, cy);
  if (!(d > 1)) return { x: o.x, y: o.y };
  const s = Math.min(reach, d - 1) / d;
  return { x: o.x + cx * s, y: o.y + cy * s };
}
