// compat/murals.js — Penumbra Wall Murals (optional).
//
// Murals draws its own 3D eye shadow for walls with a picture, and since its
// 0.15.5 for Slow Doors' image-barred doors. While it does that for a door
// and a vision source, that door's pieces and lintels are its to hide:
// Wall Profile throws no strips behind them and doesn't hide tokens
// behind them for that source, or the door would be hidden twice.
// api.coversDoorSight(wallId, visionSource) is a live, cheap answer, true only
// for the token the eye shadow is drawn from.

const MURALS_ID = "penumbra-wall-murals";

export function isActive() {
  return game.modules.get(MURALS_ID)?.active === true;
}

export function coversDoorSight(wallId, visionSource) {
  if (!wallId || !isActive()) return false;
  const fn = game.modules.get(MURALS_ID)?.api?.coversDoorSight;
  if (typeof fn !== "function") return false;
  try { return fn(wallId, visionSource) === true; } catch { return false; }
}
