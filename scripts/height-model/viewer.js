// height-model/viewer.js — the controlled token's eye: what doors, darkness regions
// and lights with Advanced Lighting off follow.

import { heightsOn } from "../host/height-flags.js";
import { eye } from "./eye.js";

let currentElevation = null;
let lastHeightsOn = null;

export function currentTokenElevation() {
  return currentElevation;
}

export function resetViewer() {
  currentElevation = null;
  lastHeightsOn = null;
}

// Reads the controlled token's eye and the scene's switch. Returns what that
// changes: "all" for the switch, "viewer" for the eye alone, null for neither.
export function updateViewer() {
  const controlled = canvas.tokens.controlled;
  const token = controlled.find(t => t.document.sight.enabled) ?? controlled[0] ?? null;
  if (!token && !game.user.isGM) return null;
  const elevation = token ? eye(token) : null;
  const on = heightsOn();
  const switched = on !== lastHeightsOn, moved = on && elevation !== currentElevation;
  currentElevation = elevation;
  lastHeightsOn = on;
  if (switched) return "all";
  return moved ? "viewer" : null;
}
