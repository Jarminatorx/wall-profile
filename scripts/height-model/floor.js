// height-model/floor.js — the ground height on the far side of a wall (elevation units).
//
// The base elevation of the scene level the sight is in (V14 Levels:
// level.elevation.base, the same value Foundry uses for a point with no
// elevation of its own); 0 when there's no level.

const viewedLevel = () => globalThis.canvas?.level;

// The level a sweep runs on, and the level a vision source's sight is on.
export const levelOfSweep = poly => poly?.level ?? viewedLevel();
export const levelOfSource = source => levelOfSweep(source?.los);

export function floorAt(level) {
  const elevation = (level ?? viewedLevel())?.elevation;
  const base = Number(elevation?.base ?? elevation?.bottom);
  return Number.isFinite(base) ? base : 0;
}
