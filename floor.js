// floor.js — the ground height on the far side of a wall (elevation units).
//
// The base elevation of the scene level the sight is in (V14 Levels:
// level.elevation.base, the same value Foundry uses for a point with no
// elevation of its own); 0 when there's no level. Later Heightmaps answers
// this with its terrain height (through compat/heightmaps.js); every caller
// already goes through here.
//
// context: { level, wall, edge, origin, poly, source } — what a terrain lookup will need.
export function floorAt(context = {}) {
  const level = context.level ?? context.poly?.level ?? context.source?.los?.level ?? globalThis.canvas?.level;
  const base = Number(level?.elevation?.base ?? level?.elevation?.bottom);
  return Number.isFinite(base) ? base : 0;
}
