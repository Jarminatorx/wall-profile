// 0.5.2: Slow Doors doors that Wall Murals shadows for a viewer: no strips or
// token hiding from Wall Profile for that viewer; floorAt on the API.
import { describe, it, expect } from "vitest";
import { createRequire } from "node:module";
import { Token, wallEdge, mods } from "./stubs.mjs";
globalThis.ClipperLib = createRequire(import.meta.url)("clipper-lib");
const S = await import("../../shadow-strips.js");
const SD = await import("../../compat/slow-doors.js");
const { floorAt, levelOfSource } = await import("../../height-model/floor.js");

const DOOR = "AbCdEfGhIjKlMnOp";
const o = { x: 0, y: 0 };
const piece = (name) => Object.assign(wallEdge(null, -50, 200, 50, 200, { id: `slow-doors-${DOOR}-${name}` }), { slowDoorsPieceBounds: { bottom: 0, top: 8 } });
const edges = [piece("leafA")];
function source(tokenId) {
  const los = { origin: { ...o }, getBounds: () => ({ x: -2000, y: -2000, width: 4000, height: 4000 }), level: { id: "L1", elevation: { base: 0 } }, edges: new Set(), config: {} };
  los.level.edges = { getEdges: () => new Set(edges) };
  const t = new Token(18, 0); t.id = tokenId;
  return { object: t, los, shape: { points: [] }, light: { points: [] }, hasActiveLayer: true };
}

describe("doorWallId", () => {
  it("door wall id from a piece or lintel id", () => {
    expect(SD.doorWallId({ id: `slow-doors-${DOOR}-leafA` })).toBe(DOOR);
    expect(SD.doorWallId({ id: `slow-doors-${DOOR}-lintel1` })).toBe(DOOR);
  });
  it("or from slowDoorsPieceBounds.wallId", () => {
    expect(SD.doorWallId({ id: "x", slowDoorsPieceBounds: { wallId: "W" } })).toBe("W");
  });
  it("not a piece: none", () => {
    expect(SD.doorWallId({ id: "wall.abc" })).toBeNull();
  });
});

describe("Wall Murals shadowing", () => {
  let covers = () => false;
  mods.set("penumbra-wall-murals", { active: true, api: { coversDoorSight: (id, src) => covers(id, src) } });
  const viewer = source("viewer");

  it("murals not covering: the piece throws its strip", () => {
    expect(S.sourceInfo(viewer).walls).toHaveLength(1);
  });
  it("murals covering this door for this viewer: no strip, no token hiding (cache redone)", () => {
    covers = (id, src) => id === DOOR && src.object.id === "viewer";
    const info = S.sourceInfo(viewer);
    expect(info.walls).toHaveLength(0);
    expect(info.overhead).toHaveLength(0);
  });
  it("another viewer: strips as before", () => {
    covers = (id, src) => id === DOOR && src.object.id === "viewer";
    expect(S.sourceInfo(source("other")).walls).toHaveLength(1);
  });
  it("murals' eye shadow off again: the strip is back", () => {
    covers = () => false;
    expect(S.sourceInfo(viewer).walls).toHaveLength(1);
  });
  it("murals failing: strips as before", () => {
    covers = () => { throw new Error("x"); };
    expect(S.sourceInfo(viewer).walls).toHaveLength(1);
  });
  it("murals inactive: strips as before", () => {
    mods.get("penumbra-wall-murals").active = false;
    covers = () => true;
    try {
      expect(S.sourceInfo(viewer).walls).toHaveLength(1);
    } finally {
      mods.delete("penumbra-wall-murals");
    }
  });
});

describe("floorAt", () => {
  it("a vision source: the level its sight is on", () => {
    expect(floorAt(levelOfSource({ los: { level: { elevation: { base: 12 } } } }))).toBe(12);
  });
  it("a level: base, else bottom", () => {
    expect(floorAt({ elevation: { bottom: 5 } })).toBe(5);
  });
});
