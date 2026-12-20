// height-model/registry.js — the edges other modules register, by edge id, and the edge epoch.
// Sweeps work on copies of edges; the id survives copying.

const ROLES = new Set(["piece", "lintel", "light"]);
const registered = new Map();
const listeners = new Set();
let epoch = 0;

// Advances whenever a registered edge is added, moved or removed: what was worked out from edges before it is stale.
export function edgeEpoch() {
  return epoch;
}

export function onEdgesChanged(listener) {
  listeners.add(listener);
}

export function edgesChanged() {
  epoch++;
  for (const listener of listeners) listener();
}

const limit = (value, none) => (Number.isFinite(value) ? value : none);

// role: "piece" and "lintel" throw shadow strips like walls; "light" is left to its owner.
// wallId: the door wall a piece or lintel belongs to.
export function registerEdge(id, { bottom, top, role, wallId = null }) {
  if (typeof id !== "string" || !id) throw new TypeError("registerEdge: id must be the edge's id");
  if (!ROLES.has(role)) throw new TypeError(`registerEdge: role must be one of ${[...ROLES].join(", ")}`);
  registered.set(id, Object.freeze({ bottom: limit(bottom, -Infinity), top: limit(top, Infinity), role, wallId }));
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
