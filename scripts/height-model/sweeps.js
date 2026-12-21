// height-model/sweeps.js — what is known of each sweep polygon.

import { setting } from "../host/settings.js";
import { advancedLighting } from "../host/height-flags.js";
import { eye, isToken, sourceBounds } from "./eye.js";
import { currentTokenElevation } from "./viewer.js";

// poly -> { span, eye, pushed }.
//   span:   the height span { b, t } the sweep tests walls against, set when it is initialised
//   eye:    the eye see-under pushed its walls for
//   pushed: Map of each edge see-under moved -> its push factor
const sweeps = new WeakMap();
const NONE_PUSHED = new Map();

function recordOf(poly) {
  let record = sweeps.get(poly);
  if (!record) sweeps.set(poly, record = { span: null, eye: null, pushed: new Map() });
  return record;
}

export function recordedSpan(poly) {
  return sweeps.get(poly)?.span ?? null;
}

export function recordSpan(poly, span) {
  recordOf(poly).span = span;
}

// Shadow strips read the eye from here, so the see-under push and the strips
// drawn on one line of sight never use two different eyes.
export function sweptEye(poly) {
  return sweeps.get(poly)?.eye ?? null;
}

export function recordEye(poly, eye) {
  recordOf(poly).eye = eye;
}

export function pushedEdges(poly) {
  return sweeps.get(poly)?.pushed ?? NONE_PUSHED;
}

export function recordPushed(poly, edge, k) {
  recordOf(poly).pushed.set(edge, k);
}

// A sweep's edge set is built afresh each time its edges are identified.
export function forgetPushed(poly) {
  sweeps.get(poly)?.pushed.clear();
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

// Whether a light's or sound's sweep runs at the controlled token's eye: Advanced
// Lighting is off for the world and for the document.
export function followsViewer(doc) {
  return !setting("advancedLighting") && !advancedLighting(doc);
}

// The height span a sweep tests walls against: a token's eye (its feet to
// its eye when it moves), a light's or sound's own range, or the controlled
// token's eye for a light with Advanced Lighting off.
export function objectSpan(object, type) {
  if (isToken(object)) {
    const e = eye(object);
    return { b: type === "move" ? Number(object.document?.elevation ?? 0) : e, t: e };
  }
  const P = foundry.canvas.placeables;
  if (isInstance(object, P.AmbientLight) || isInstance(object, P.AmbientSound)) {
    const doc = object.document ?? {};
    const viewer = currentTokenElevation();
    if (!followsViewer(doc) || viewer === null) {
      const { bottom, top } = sourceBounds(doc);
      return { b: bottom, t: top };
    }
    return { b: viewer, t: viewer };
  }
  return { b: -Infinity, t: Infinity };
}

// api.sweepSpan: the span recorded when the sweep was initialised, else the
// span worked out from its source; null for a sweep with no source object.
export function sweepSpan(poly) {
  const recorded = recordedSpan(poly);
  if (recorded) return { b: recorded.b, t: recorded.t };
  const object = sweepObject(poly?.origin, poly?.config);
  return object ? objectSpan(object, poly.config?.type) : null;
}
