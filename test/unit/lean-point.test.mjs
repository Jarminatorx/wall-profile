// 0.6.5: one lean point per eye, every wall seen from it.
import { describe, it, expect, beforeAll } from "vitest";
import { createRequire } from "node:module";
import { Token, wall, wallEdge, settings, mods } from "./stubs.mjs";
globalThis.ClipperLib = createRequire(import.meta.url)("clipper-lib");
const S = await import("../../scripts/vision/shadow-strips.js");
const L = await import("../../scripts/core/lean.js");

canvas.dimensions = { size: 100, distance: 5 };   // 20 px a foot
const token = Object.assign(new Token(19.5, 0), { id: "t", w: 100, h: 100 });
function source(edges, o = { x: 0, y: 0 }) {
  const los = { origin: { ...o }, getBounds: () => ({ x: -3000, y: -3000, width: 6000, height: 6000 }), level: { id: `L${Math.random()}`, elevation: { base: 0 } }, edges: new Set(), config: {} };
  los.level.edges = { getEdges: () => new Set(edges) };
  return { object: token, los, shape: { points: [] }, light: { points: [] }, hasActiveLayer: true };
}

describe("two walls meeting at a corner", () => {
  // Two 12 ft walls on one line, meeting at (0, 60): the token's centre is beside the corner.
  let info;
  beforeAll(() => {
    const left = wallEdge(wall("L", 0, 12), -400, 60, 0, 60), right = wallEdge(wall("R", 0, 12), 0, 60, 400, 60);
    info = S.sourceInfo(source([left, right], { x: 30, y: 0 }));
  });
  it("two walls meeting at a corner: both seen from the same point", () => {
    expect(info.walls).toHaveLength(2);
    expect(info.walls[0].vantage.x).toBeNear(info.walls[1].vantage.x);
    expect(info.walls[0].vantage.y).toBeNear(info.walls[1].vantage.y);
  });
  it("that point leans toward them", () => {
    expect(info.lean).toBeTruthy();
    expect(info.lean.y).toBeNear(info.walls[0].vantage.y);
    expect(info.lean.y).toBeGreaterThan(30);
  });
});

it("one wall: the same lean as 0.6.4", () => {
  // straight toward it, faded
  const info = S.sourceInfo(source([wallEdge(wall("one", null, 3), -500, 60, 500, 60)]));
  const per = L.leanToward({ x: 0, y: 0 }, { x: -500, y: 60 }, { x: 500, y: 60 }, 40, 400);   // Lean Range 20 ft = 400 px
  expect(info.lean.x).toBeNear(per.x);
  expect(info.lean.y).toBeNear(per.y);
});

it("between two low walls: no lean", () => {
  const info = S.sourceInfo(source([wallEdge(wall("n", null, 3), -500, -60, 500, -60), wallEdge(wall("s", null, 3), -500, 60, 500, 60)]));
  expect(info.lean.x).toBeNear(0);
  expect(info.lean.y).toBeNear(0);
});

describe("the point stays on the token's side of every wall", () => {
  it("a wall between the centre and the point: stops 1 px short of it", () => {
    const v = L.vantageFor({ x: 0, y: 0 }, { x: 0, y: 40 }, { x: -50, y: 20 }, { x: 50, y: 20 });
    expect(v.y).toBeLessThan(20);
    expect(v.y).toBeGreaterThan(18);
  });
  it("otherwise the point itself", () => {
    expect(L.vantageFor({ x: 0, y: 0 }, { x: 0, y: 40 }, { x: -50, y: 60 }, { x: 50, y: 60 }).y).toBe(40);
  });
});

describe("Murals", () => {
  it("a mural wall: no strip from Wall Profile, but the eye leans toward it", () => {
    mods.set("penumbra-wall-murals", { active: true, api: { castsEyeShadow: id => id === "M" } });
    try {
      const mural = wallEdge(wall("M", 1, 11), -500, 60, 500, 60, { sight: 0, move: 0 });
      const info = S.sourceInfo(source([mural]));
      expect(info.walls).toHaveLength(0);
      expect(info.lean.y).toBeGreaterThan(30);
    } finally {
      mods.delete("penumbra-wall-murals");
    }
  });
  it("Murals' castsEyeShadow throwing: reported once, the wall leaves the lean alone", () => {
    mods.set("penumbra-wall-murals", { active: true, api: { castsEyeShadow: () => { throw new Error("broken"); } } });
    const errors = [], error = console.error;
    console.error = (...a) => errors.push(a);
    try {
      const info = S.sourceInfo(source([wallEdge(wall("M2", 1, 11), -500, 60, 500, 60, { sight: 0, move: 0 })]));
      S.sourceInfo(source([wallEdge(wall("M3", 1, 11), -500, 60, 500, 60, { sight: 0, move: 0 })]));
      console.error = error;
      expect(info.walls).toHaveLength(0);
      expect(errors).toHaveLength(1);
      expect(errors[0][0]).toMatch(/castsEyeShadow failed/);
    } finally {
      console.error = error;
      mods.delete("penumbra-wall-murals");
    }
  });
});

describe("the API with no wall", () => {
  const { eyeLean } = S;
  it("leanPoint(source) with no wall: the eye's one point", () => {
    const p = eyeLean(source([wallEdge(wall("api", null, 3), -500, 60, 500, 60)]));
    expect(p).toBeTruthy();
    expect(p.y).toBeGreaterThan(30);
  });
  it("Lean off: the centre", () => {
    settings.lean = false;
    try {
      const q = eyeLean(source([wallEdge(wall("api2", null, 3), -500, 60, 500, 60)]));
      expect(q).toBeTruthy();
      expect(q.x).toBeNear(0);
      expect(q.y).toBeNear(0);
    } finally {
      delete settings.lean;
    }
  });
});

describe("the viewer's model and the copy api.debug hands out", () => {
  const vs = source([wallEdge(wall("one", null, 3), -500, 60, 500, 60)]);
  it("the model is frozen all the way down", () => {
    const info = S.sourceInfo(vs);
    expect(Object.isFrozen(info)).toBe(true);
    expect(Object.isFrozen(info.walls[0].vantage)).toBe(true);
  });
  it("a caller's change to its copy leaves the model as it was", () => {
    const copy = S.sourceInfoCopy(vs);
    expect(copy.walls[0].vantage).toEqual(S.sourceInfo(vs).walls[0].vantage);
    copy.walls.length = 0;
    expect(S.sourceInfo(vs).walls).toHaveLength(1);
    expect(Object.keys(copy).sort()).toEqual(Object.keys(S.sourceInfo(vs)).sort());
  });
});
