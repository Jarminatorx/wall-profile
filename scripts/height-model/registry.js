// height-model/registry.js — the edges other modules register, by edge id.
// Sweeps work on copies of edges; the id survives copying.

import { finiteOr } from "../core/numbers.js";
import { advanceEdgeEpoch, announceEdges } from "../host/edge-epoch.js";

const ROLES = new Set(["piece", "lintel", "light", "other"]);
const registered = new Map();
const listeners = new Set();

export function onEdgesChanged(listener) {
  listeners.add(listener);
}

// Also the api's edgesChanged: a module calls it for an edge it changed in place, a door's own Edge held open.
export function edgesChanged() {
  advanceEdgeEpoch();
  for (const listener of listeners) listener();
  announceEdges();
}

// role: "piece" and "lintel" throw shadow strips like walls; "light" is left to its owner;
// "other" is an edge its owner handles whole, with its wall's bounds and no strip.
// wallId: the door wall a piece or lintel belongs to.
export function registerEdge(id, { bottom, top, role, wallId = null }) {
  if (typeof id !== "string" || !id) throw new TypeError("registerEdge: id must be the edge's id");
  if (!ROLES.has(role)) throw new TypeError(`registerEdge: role must be one of ${[...ROLES].join(", ")}`);
  registered.set(id, Object.freeze({ bottom: finiteOr(bottom, -Infinity), top: finiteOr(top, Infinity), role, wallId }));
  edgesChanged();
}

export function unregisterEdge(id) {
  if (registered.delete(id)) edgesChanged();
}

export function registeredEdge(id) {
  return registered.get(id) ?? null;
}

export function clearEdges() {
  if (!registered.size) return;
  registered.clear();
  edgesChanged();
}
