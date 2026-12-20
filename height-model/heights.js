// height-model/heights.js — the wall bounds sight, movement and light sweeps test against.

import { wallBounds } from "../height-flags.js";
import { settingOr } from "../settings.js";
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
