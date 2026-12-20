// compat/murals.js — Penumbra Wall Murals (optional).
//
// Murals draws its own 3D eye shadow for walls with a picture, and since its
// 0.15.5 for Slow Doors' image-barred doors. While it does that for a door
// and a vision source, that door's pieces and lintels are its to hide:
// Wall Profile throws no strips behind them and doesn't hide tokens
// behind them for that source, or the door would be hidden twice.
// api.coversDoorSight(wallId, visionSource) is a live, cheap answer, true only
// for the token the eye shadow is drawn from.

import { moduleActive } from "../host/const.js";
import { errorOnce } from "../host/log.js";

const MURALS_ID = "penumbra-wall-murals";

export function isActive() {
  return moduleActive(MURALS_ID);
}

export function coversDoorSight(wallId, visionSource) {
  if (!wallId || !isActive()) return false;
  const fn = game.modules.get(MURALS_ID)?.api?.coversDoorSight;
  if (typeof fn !== "function") return false;
  try { return fn(wallId, visionSource) === true; }
  catch (err) { errorOnce("murals.coversDoorSight", "Wall Murals' api.coversDoorSight failed; Wall Profile shadows its doors itself", err); return false; }
}

// Whether a wall's mural casts the eye shadow for sight (Murals'
// api.castsEyeShadow(wall), if it has one): such a wall counts toward the
// eye's lean point like a low plain wall, so Murals and Wall Profile lean together.
export function castsEyeShadow(wallId) {
  if (!wallId || !isActive()) return false;
  const fn = game.modules.get(MURALS_ID)?.api?.castsEyeShadow;
  if (typeof fn !== "function") return false;
  try { return fn(wallId) === true; }
  catch (err) { errorOnce("murals.castsEyeShadow", "Wall Murals' api.castsEyeShadow failed; its walls don't count for the lean", err); return false; }
}
