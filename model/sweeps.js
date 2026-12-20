// model/sweeps.js — what is known of each sweep polygon.

import { settingOr } from "../settings.js";
import { advancedLighting } from "../height-flags.js";
import { eye, isToken, sourceBounds } from "./eye.js";
import { currentTokenElevation } from "./viewer.js";

// Each sweep's height span { b, t }, set when it is initialised.
const spans = new WeakMap();

export function spanOf(poly) {
  return spans.get(poly) ?? null;
}

export function setSpan(poly, span) {
  spans.set(poly, span);
}

// The placeable a sweep runs for, from the arguments of its initialize().
export function sweepObject(origin, config) {
  return config?.source?.object ?? origin?.object;
}

// Where a vision source sees from.
export function sourceOrigin(visionSource) {
  return visionSource?.los?.origin ?? { x: visionSource?.x, y: visionSource?.y };
}

function isInstance(object, cls) {
  return typeof cls === "function" && object instanceof cls;
}

// The height span a sweep tests walls against: a token's eye (its feet to
// its eye when it moves), a light's or sound's own range, or the controlled
// token's eye for a light with Advanced Lighting off.
export function sweepSpan(object, type) {
  if (isToken(object)) {
    const e = eye(object);
    return { b: type === "move" ? Number(object.document?.elevation ?? 0) : e, t: e };
  }
  const P = foundry.canvas.placeables;
  if (isInstance(object, P.AmbientLight) || isInstance(object, P.AmbientSound)) {
    const doc = object.document ?? {};
    const viewer = currentTokenElevation();
    if (settingOr("advancedLighting") || advancedLighting(doc) || viewer === null) {
      const { bottom, top } = sourceBounds(doc);
      return { b: bottom, t: top };
    }
    return { b: viewer, t: viewer };
  }
  return { b: -Infinity, t: Infinity };
}
