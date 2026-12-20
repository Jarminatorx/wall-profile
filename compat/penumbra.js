// compat/penumbra.js — the only file that knows Penumbra's edge convention.
// Light-only edges carrying edge.heightBounds = { bottom, top } belong to
// Penumbra (the shared contract with Slow Doors); Wall Profile never
// touches them.

import { finiteOr } from "../core/numbers.js";

export function ownsEdge(edge) {
  return !!edge && edge.heightBounds !== undefined && edge.heightBounds !== null;
}

// { bottom, top } from the marker, ±Infinity for no limit; null for an edge without one.
export function markedBounds(edge) {
  if (!ownsEdge(edge)) return null;
  return { bottom: finiteOr(edge.heightBounds.bottom, -Infinity), top: finiteOr(edge.heightBounds.top, Infinity) };
}
