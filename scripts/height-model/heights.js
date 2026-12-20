// height-model/heights.js — the wall bounds sight, movement and light sweeps test against.

import { wallBounds, heightsOn } from "../host/height-flags.js";
import { settingOr } from "../host/settings.js";
import { floorAt } from "./floor.js";

// The stored bounds, with Default Wall Height as the top of a wall that has
// none (counted from the floor of `level`, the sweep's, for a wall with no
// bottom). The wall sheet, the scroll wheel and the labels show stored bounds.
export function effectiveWallBounds(wall, level) {
  const bounds = wallBounds(wall);
  const height = settingOr("defaultWallHeight");
  if (Number.isFinite(bounds.top) || height <= 0) return bounds;
  const base = Number.isFinite(bounds.bottom) ? bounds.bottom : floorAt(level);
  return { bottom: bounds.bottom, top: base + height };
}

export const FULL_HEIGHT = Object.freeze({ bottom: -Infinity, top: Infinity });

// The bounds a sweep tests a wall against: full height where Advanced Vision
// is off in the wall's scene (the viewed scene for a wall that names none).
export function sweepBounds(wall, level) {
  const scene = (wall.document ?? wall).parent ?? undefined;
  return heightsOn(scene) ? effectiveWallBounds(wall, level) : FULL_HEIGHT;
}

// Whether an edge with these bounds stops a sweep with this span { b, t }: no part of the span lies outside them.
// A span that is no number lies outside nothing, so every edge stops it, as in core.
export function blocks(span, bounds) {
  return !(span.b < bounds.bottom || span.t > bounds.top);
}
