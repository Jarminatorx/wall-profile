import { describe, it, expect } from "vitest";
import "./stubs.mjs";
const g = await import("../../scripts/core/geometry.js");

describe("pushFactor", () => {
  it("eye 15 under a wall bottom 10 over floor 0: k = 15 / 5 = 3", () => {
    expect(g.pushFactor(15, 0, 10)).toBeNear(3);
  });
  it("floor 5: k = (30 - 5) / (30 - 10)", () => {
    expect(g.pushFactor(30, 5, 10)).toBeNear(25 / 20);
  });
  it("eye at the bottom: no push (the wall blocks)", () => {
    expect(g.pushFactor(10, 0, 10)).toBeNull();
  });
  it("eye below the bottom: no push", () => {
    expect(g.pushFactor(8, 0, 10)).toBeNull();
  });
  it("bottom on the floor: no push", () => {
    expect(g.pushFactor(15, 10, 10)).toBeNull();
  });
  it("no bottom / no eye: no push", () => {
    expect(g.pushFactor(15, 0, -Infinity)).toBeNull();
    expect(g.pushFactor(NaN, 0, 10)).toBeNull();
  });
});

describe("pushPoint", () => {
  it("a point pushed keeps its bearing from the viewer, k times as far", () => {
    expect(g.pushPoint({ x: 10, y: 10 }, { x: 20, y: 30 }, 3)).toMatchObject({ x: 40, y: 70 });
  });
});

describe("segmentDistance", () => {
  it("distance to a segment, middle", () => {
    expect(g.segmentDistance({ x: 0, y: 0 }, { x: -5, y: 7 }, { x: 5, y: 7 })).toBeNear(7);
  });
  it("distance to a segment, end", () => {
    expect(g.segmentDistance({ x: 0, y: 0 }, { x: 3, y: 4 }, { x: 9, y: 4 })).toBeNear(5);
  });
});

describe("farthestCorner", () => {
  it("farthest corner of the bounds", () => {
    expect(g.farthestCorner({ x: 0, y: 0 }, { x: -10, y: -10, width: 40, height: 20 })).toBeNear(Math.hypot(30, 10));
  });
});
