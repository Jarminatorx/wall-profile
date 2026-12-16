// quality.js — the client "Quality" setting (High by default).
//
// Every level does the same work at the same moments (a token's line of
// sight changes, its strips are redone that frame), so nothing lags or
// steps. Lower levels make that work lighter by drawing coarser: the
// vision shape is simplified, and strips thinner than a few pixels are left
// out. What a player can make out is the same at every level; only the
// edges are rougher.

import { setting } from "./const.js";

export const QUALITY = {
  high:   { tolerance: 0,   minStrip: 0.5 },   // as Foundry draws it
  medium: { tolerance: 1.5, minStrip: 2 },
  low:    { tolerance: 4,   minStrip: 4 }
};

export function quality() {
  const key = setting("quality") ?? "high";
  return { key, ...(QUALITY[key] ?? QUALITY.high) };
}

// A closed flat polygon with points closer than `tol` px to the line
// between their neighbours dropped (Ramer-Douglas-Peucker, both halves of
// the loop). tol 0: the same array.
export function simplify(flat, tol) {
  const n = flat.length / 2;
  if (!(tol > 0) || n < 8) return flat;
  const keep = new Uint8Array(n);
  // Split the loop at point 0 and the point farthest from it.
  let far = 0, best = -1;
  for (let i = 1; i < n; i++) { const d = (flat[2 * i] - flat[0]) ** 2 + (flat[2 * i + 1] - flat[1]) ** 2; if (d > best) { best = d; far = i; } }
  keep[0] = keep[far] = 1;
  const t2 = tol * tol;
  const stack = [[0, far], [far, n]];
  while (stack.length) {
    const [a, b] = stack.pop();
    const ax = flat[2 * a], ay = flat[2 * a + 1], bi = b % n, bx = flat[2 * bi], by = flat[2 * bi + 1];
    const dx = bx - ax, dy = by - ay, L2 = dx * dx + dy * dy;
    let idx = -1, max = t2;
    for (let i = a + 1; i < b; i++) {
      const px = flat[2 * i] - ax, py = flat[2 * i + 1] - ay;
      const d2 = L2 > 0 ? (px * dy - py * dx) ** 2 / L2 : px * px + py * py;
      if (d2 > max) { max = d2; idx = i; }
    }
    if (idx >= 0) { keep[idx] = 1; stack.push([a, idx], [idx, b]); }
  }
  const out = [];
  for (let i = 0; i < n; i++) if (keep[i]) out.push(flat[2 * i], flat[2 * i + 1]);
  return out.length >= 6 ? out : flat;
}
