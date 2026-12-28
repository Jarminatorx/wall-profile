// height-model/heights.js — the wall bounds sight, movement and light sweeps test against.

import { wallBounds, heightsOn } from "../host/height-flags.js";
import { setting } from "../host/settings.js";
import { floorAt } from "./floor.js";
import { standingBounds } from "./providers.js";

// The stored bounds, with Default Wall Height as the top of a wall that has
// none (counted from the floor of `level`, the sweep's, for a wall with no
// bottom). The wall sheet, the scroll wheel and the labels show stored bounds.
export function effectiveWallBounds(wall, level) {
  return withDefaultTop(wallBounds(wall), () => floorAt(level));
}

function withDefaultTop(bounds, floor) {
  const height = setting("defaultWallHeight");
  if (Number.isFinite(bounds.top) || height <= 0) return bounds;
  const base = Number.isFinite(bounds.bottom) ? bounds.bottom : floor();
  return { bottom: bounds.bottom, top: base + height };
}

// The bounds where the wall really stands (a provider may know: a wall on a hill). Sweeps and strips test against
// these; they are never what is saved or shown.
export function placedWallBounds(wall, level) {
  return standingBounds(wall, withDefaultTop(wallBounds(wall), () => 0), level) ?? effectiveWallBounds(wall, level);
}

export const FULL_HEIGHT = Object.freeze({ bottom: -Infinity, top: Infinity });

// The bounds a sweep tests a wall against: full height where Advanced Vision
// is off in the wall's scene (the viewed scene for a wall that names none).
export function sweepBounds(wall, level) {
  const scene = (wall.document ?? wall).parent ?? undefined;
  return heightsOn(scene) ? placedWallBounds(wall, level) : FULL_HEIGHT;
}

// Whether an edge with these bounds stops a sweep with this span { b, t }: no part of the span lies outside them.
// A span that is no number lies outside nothing, so every edge stops it, as in core.
export function blocks(span, bounds) {
  return !(span.b < bounds.bottom || span.t > bounds.top);
}
