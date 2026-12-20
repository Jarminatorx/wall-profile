let epoch = 0;

// Advances whenever a registered edge is added, moved or removed, and whenever a wall of the scene changes: what was worked out from edges before it is stale.
export function edgeEpoch() {
  return epoch;
}

export function advanceEdgeEpoch() {
  epoch++;
}
