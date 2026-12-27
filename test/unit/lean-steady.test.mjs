import { describe, it, expect } from "vitest";
import { createRequire } from "node:module";
import { Token, wall, wallEdge } from "./stubs.mjs";
globalThis.ClipperLib = createRequire(import.meta.url)("clipper-lib");
const S = await import("../../scripts/vision/shadow-strips.js");
const R = await import("../../scripts/height-model/registry.js");

describe("walls that throw no strip", () => {
  canvas.dimensions = { size: 100, distance: 5 };
  const token = Object.assign(new Token(19.5, 0), { id: "t", w: 100, h: 100 });
  function leanAt(edges, x) {
    const los = { origin: { x, y: 620 }, getBounds: () => ({ x: -3000, y: -3000, width: 6000, height: 6000 }), level: { id: `L${Math.random()}`, elevation: { base: 0 } }, edges: new Set(), config: {} };
    los.level.edges = { getEdges: () => new Set(edges) };
    return S.sourceInfo({ object: token, los, shape: { points: [] }, light: { points: [] }, hasActiveLayer: true }).lean.y;
  }
  const spread = edges => {
    const ys = [];
    for (let x = 300; x <= 1200; x += 50) ys.push(leanAt(edges, x));
    return Math.max(...ys) - Math.min(...ys);
  };
  const left = wallEdge(wall("L", 0, 12), 200, 500, 550, 500), right = wallEdge(wall("R", 0, 12), 950, 500, 1300, 500);
  const middle = extra => wallEdge(wall("M", 1, 11), 550, 500, 950, 500, extra);

  it("a gap in the run changes the lean along it", () => {
    expect(spread([left, right])).toBeGreaterThan(1);
  });
  it("a wall with sight None that stops movement fills the gap", () => {
    expect(spread([left, middle({ sight: 0 }), right])).toBeLessThan(1e-6);
  });
  it("a wall that stops nothing leaves the gap", () => {
    expect(leanAt([left, middle({ sight: 0, move: 0 }), right], 750)).toBeNear(leanAt([left, right], 750));
  });
  it("another module's edge leaves the gap", () => {
    R.registerEdge("M", { bottom: 1, top: 11, role: "other", wallId: "M" });
    try {
      expect(leanAt([left, middle({ sight: 0 }), right], 750)).toBeNear(leanAt([left, right], 750));
    } finally {
      R.unregisterEdge("M");
    }
  });
});
