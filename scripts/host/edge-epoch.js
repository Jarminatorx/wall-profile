let epoch = 0;

// Advances whenever a registered edge is added, moved or removed, and whenever a wall of the scene changes: what was worked out from edges before it is stale.
export function edgeEpoch() {
  return epoch;
}

export function advanceEdgeEpoch() {
  epoch++;
}

let announced = false;

// wallProfile.edgesChanged fires once a tick, however many edges changed in it.
export function announceEdges() {
  if (announced) return;
  announced = true;
  queueMicrotask(() => {
    announced = false;
    Hooks.callAll("wallProfile.edgesChanged");
  });
}
