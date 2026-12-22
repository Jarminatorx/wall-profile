import { describe, it, expect } from "vitest";
import { createRequire } from "node:module";
import { Token, wall, wallEdge } from "./stubs.mjs";
globalThis.ClipperLib = createRequire(import.meta.url)("clipper-lib");
const S = await import("../../scripts/vision/shadow-strips.js");
const R = await import("../../scripts/height-model/registry.js");
const L = await import("../../scripts/core/lean.js");

const RANGE = 400;
const seg = (ax, ay, bx, by) => ({ a: { x: ax, y: ay }, b: { x: bx, y: by } });

describe("a run of low walls on one line", () => {
  const run = [[200, 550], [550, 950], [950, 1300]].map(([x0, x1]) => seg(x0, 500, x1, 500));
  const points = [];
  for (let x = 300; x <= 1200; x += 25) points.push({ x, p: L.eyeLeanPoint({ x, y: 620 }, run, 40, RANGE) });

  it("the lean is the same everywhere along the run", () => {
    const ys = points.map(({ p }) => p.y);
    expect(Math.max(...ys) - Math.min(...ys)).toBeLessThan(1e-9);
    expect(ys[0]).toBeLessThan(600);
  });
  it("it never pulls sideways", () => {
    for (const { x, p } of points) expect(Math.abs(p.x - x)).toBeLessThan(1e-9);
  });
});

it("into an L corner the eye leans toward both walls evenly", () => {
  const p = L.eyeLeanPoint({ x: 180, y: 180 }, [seg(0, 100, 400, 100), seg(100, 0, 100, 400)], 40, RANGE);
  expect(p.x).toBeLessThan(180);
  expect(p.x).toBeNear(p.y);
});

it("between two walls there is no lean", () => {
  expect(L.eyeLeanPoint({ x: 0, y: 0 }, [seg(-500, -60, 500, -60), seg(-500, 60, 500, 60)], 40, RANGE).y).toBeNear(0);
});

it("an eye crossing two walls a pixel at a time never jumps", () => {
  const walls = [seg(0, 500, 1000, 500), seg(0, 580, 1000, 580)];
  let prev = null, jump = 0;
  for (let y = 440; y <= 640; y++) {
    const p = L.eyeLeanPoint({ x: 500, y }, walls, 45, RANGE);
    if (prev) jump = Math.max(jump, Math.hypot(p.x - prev.x, p.y - prev.y));
    prev = p;
  }
  expect(jump).toBeLessThan(3);
});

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
