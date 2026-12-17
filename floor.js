// floor.js — the ground height on the far side of a wall (elevation units),
// and the wall bounds sight, movement and light sweeps test against.
//
// The base elevation of the scene level the sight is in (V14 Levels:
// level.elevation.base, the same value Foundry uses for a point with no
// elevation of its own); 0 when there's no level. Later Heightmaps answers
// this with its terrain height (through compat/heightmaps.js); every caller
// already goes through here.

import { wallBounds } from "./height-flags.js";
import { settingOr } from "./settings.js";

// context: { level, wall, edge, origin, poly, source } — what a terrain lookup will need.
export function floorAt(context = {}) {
  const level = context.level ?? context.poly?.level ?? context.source?.los?.level ?? globalThis.canvas?.level;
  const base = Number(level?.elevation?.base ?? level?.elevation?.bottom);
  return Number.isFinite(base) ? base : 0;
}

// The stored bounds, with Default Wall Height as the top of a wall that has
// none (counted from the floor of the sweep's level for a wall with no
// bottom). The wall sheet, the scroll wheel and the labels show stored bounds.
export function effectiveWallBounds(wall, context = {}) {
  const bounds = wallBounds(wall);
  const height = Number(settingOr("defaultWallHeight"));
  if (Number.isFinite(bounds.top) || !(height > 0)) return bounds;
  const base = Number.isFinite(bounds.bottom) ? bounds.bottom : floorAt({ wall, ...context });
  return { bottom: bounds.bottom, top: base + height };
}
