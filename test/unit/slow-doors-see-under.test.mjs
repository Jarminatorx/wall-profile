// 0.4.8: walls Slow Doors looks under itself are left out of see-under.
import { describe, it, expect, beforeAll } from "vitest";
import { createRequire } from "node:module";
import { Token, wall, wallEdge, sweep, reach, mods } from "./stubs.mjs";
globalThis.ClipperLib = createRequire(import.meta.url)("clipper-lib");
const { seeUnder } = await import("../../see-under.js");
const S = await import("../../shadow-strips.js");
const SD = await import("../../compat/slow-doors.js");

const o = { x: 0, y: 0 };
const doorWall = wall("door1", 8, 108), other = wall("plain1", 8, 108);
const doorEdge = wallEdge(doorWall, -100, 200, 100, 200);
const plainEdge = wallEdge(other, 300, -100, 300, 100);
let poly;

describe("Slow Doors without managesWall (before its update): see-under pushes both, as in 0.4.7", () => {
  beforeAll(() => { mods.set("slow-doors", { active: true, api: {} }); });
  it("no managesWall: the closed door wall is pushed by see-under (x1.667)", () => {
    poly = sweep(o, new Token(20), [doorEdge, plainEdge]);
    seeUnder(poly);
    expect(reach(o, 90, poly.edges)).toBeNear(200 * 20 / 12);
  });
  it("no managesWall: nothing managed", () => {
    expect(SD.managesWall(doorEdge)).toBe(false);
  });
});

describe("with managesWall: the door wall is left as the height test (Slow Doors) gave it, the other is pushed", () => {
  it("managed: the door wall is not pushed by Wall Profile", () => {
    mods.set("slow-doors", { active: true, api: { managesWall: id => id === "door1" } });
    poly = sweep(o, new Token(20), [doorEdge, plainEdge]);
    seeUnder(poly);
    expect(reach(o, 90, poly.edges)).toBeNear(200);
  });
  it("managed: a plain wall beside it still is", () => {
    expect(reach(o, 0, poly.edges)).toBeNear(300 * 20 / 12);
  });
  it("managesWall by the edge's wall id", () => {
    expect(SD.managesWall(doorEdge)).toBe(true);
    expect(SD.managesWall(plainEdge)).toBe(false);
  });
});

describe("Slow Doors inactive or throwing: nothing managed", () => {
  it("Slow Doors off: nothing managed", () => {
    mods.set("slow-doors", { active: false, api: { managesWall: () => true } });
    expect(SD.managesWall(doorEdge)).toBe(false);
  });
  it("managesWall throws: nothing managed", () => {
    mods.set("slow-doors", { active: true, api: { managesWall: () => { throw new Error("x"); } } });
    expect(SD.managesWall(doorEdge)).toBe(false);
  });
});

describe("strips still apply to a managed door wall (a low one, seen from above)", () => {
  it("managed door wall: still throws its strip", () => {
    mods.set("slow-doors", { active: true, api: { managesWall: id => id === "low" } });
    const low = wallEdge(wall("low", null, 3), -500, 200, 500, 200);
    const token = new Token(6, 0);
    const los = { origin: { ...o }, getBounds: () => ({ x: -2000, y: -2000, width: 4000, height: 4000 }), level: { id: "L9", elevation: { base: 0 } }, edges: new Set() };
    los.level.edges = { getEdges: () => new Set([low]) };
    try {
      const info = S.sourceInfo({ object: token, los, shape: { points: [] }, light: { points: [] }, hasActiveLayer: true });
      expect(info.walls).toHaveLength(1);
      expect(info.walls[0].kFar).toBeNear(2);
    } finally {
      mods.delete("slow-doors");
    }
  });
});
