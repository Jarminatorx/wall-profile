import { describe, it, expect, afterEach } from "vitest";
import { createRequire } from "node:module";
import { Token, wall, wallEdge, sweep, reach } from "./stubs.mjs";
globalThis.ClipperLib = createRequire(import.meta.url)("clipper-lib");
const { seeUnder } = await import("../../scripts/vision/see-under.js");
const S = await import("../../scripts/vision/shadow-strips.js");
const R = await import("../../scripts/height-model/registry.js");
const P = await import("../../scripts/height-model/providers.js");

const o = { x: 0, y: 0 };
const CLIENT = "some-client";
canvas.dimensions = { size: 100, distance: 5 };

function source(edges, tokenId = "viewer") {
  const los = { origin: { ...o }, getBounds: () => ({ x: -3000, y: -3000, width: 6000, height: 6000 }), level: { id: "L1", elevation: { base: 0 } }, config: {} };
  los.level.edges = { getEdges: () => new Set(edges) };
  const token = Object.assign(new Token(18, 0), { id: tokenId, w: 100, h: 100 });
  return { object: token, los, shape: { points: [] }, light: { points: [] }, hasActiveLayer: true };
}

afterEach(() => {
  P.registerProvider(CLIENT, {});
  R.clearEdges();
});

describe("registerProvider", () => {
  it("refuses a missing module id and an answer that is no function", () => {
    expect(() => P.registerProvider("", {})).toThrow(TypeError);
    expect(() => P.registerProvider(CLIENT, { seesUnder: true })).toThrow(TypeError);
  });
  it("light edges are read once a provider says it reads them", () => {
    expect(P.lightEdgesRead()).toBe(false);
    P.registerProvider(CLIENT, { readsLightEdges: () => true });
    expect(P.lightEdgesRead()).toBe(true);
  });
  it("a module that registers again replaces its answers", () => {
    P.registerProvider(CLIENT, { seesUnder: () => true });
    P.registerProvider(CLIENT, { countsForLean: () => true });
    expect(P.seesUnder("W")).toBe(false);
    expect(P.countsForLean("W")).toBe(true);
  });
  it("any one provider saying yes is a yes", () => {
    P.registerProvider(CLIENT, { seesUnder: () => false });
    P.registerProvider("another-client", { seesUnder: id => id === "W" });
    try {
      expect(P.seesUnder("W")).toBe(true);
      expect(P.seesUnder("X")).toBe(false);
    } finally {
      P.registerProvider("another-client", {});
    }
  });
  it("answers for a wall's window: saving every change itself, and the fields it saves", () => {
    const mine = {};
    expect(P.appliesWallChanges()).toBe(false);
    P.registerProvider(CLIENT, { appliesWallChanges: () => true, ownsConfigField: el => el === mine });
    expect(P.appliesWallChanges()).toBe(true);
    expect(P.ownsConfigField(mine)).toBe(true);
    expect(P.ownsConfigField({})).toBe(false);
  });
  it("a provider that throws answers no and is reported once", () => {
    const errors = [], error = console.error;
    console.error = (...args) => errors.push(args);
    try {
      P.registerProvider(CLIENT, { shadowsDoor: () => { throw new Error("broken"); } });
      expect(P.shadowsDoor("W", {})).toBe(false);
      expect(P.shadowsDoor("W", {})).toBe(false);
    } finally {
      console.error = error;
    }
    expect(errors).toHaveLength(1);
    expect(errors[0][0]).toMatch(/some-client's shadowsDoor failed/);
  });
});

describe("seesUnder", () => {
  const doorEdge = wallEdge(wall("door1", 8, 108), -100, 200, 100, 200);
  const plainEdge = wallEdge(wall("plain1", 8, 108), 300, -100, 300, 100);

  it("a wall its provider looks under is left where it stands; the wall beside it is pushed", () => {
    P.registerProvider(CLIENT, { seesUnder: id => id === "door1" });
    const poly = sweep(o, new Token(20), [doorEdge, plainEdge]);
    seeUnder(poly);
    expect(reach(o, 90, poly.edges)).toBeNear(200);
    expect(reach(o, 0, poly.edges)).toBeNear(300 * 20 / 12);
  });
  it("a low wall its provider looks under still throws its strip", () => {
    P.registerProvider(CLIENT, { seesUnder: id => id === "low" });
    const info = S.sourceInfo(source([wallEdge(wall("low", null, 3), -500, 200, 500, 200)]));
    expect(info.walls).toHaveLength(1);
    expect(info.walls[0].kFar).toBeNear(18 / 15);
  });
  it("with no provider the wall is pushed", () => {
    const poly = sweep(o, new Token(20), [doorEdge]);
    seeUnder(poly);
    expect(reach(o, 90, poly.edges)).toBeNear(200 * 20 / 12);
  });
});

describe("shadowsDoor", () => {
  const leaf = wallEdge(null, -50, 200, 50, 200, { id: "leaf" });
  const viewer = source([leaf]);
  let shadowed = false;
  const register = () => {
    R.registerEdge("leaf", { bottom: 0, top: 8, role: "piece", wallId: "W1" });
    P.registerProvider(CLIENT, { shadowsDoor: (id, src) => shadowed && id === "W1" && src.object.id === "viewer" });
  };

  it("a door its provider shadows for this viewer throws no strip; the cached strips are redone", () => {
    register();
    shadowed = false;
    expect(S.sourceInfo(viewer).walls).toHaveLength(1);
    shadowed = true;
    expect(S.sourceInfo(viewer).walls).toHaveLength(0);
    shadowed = false;
    expect(S.sourceInfo(viewer).walls).toHaveLength(1);
  });
  it("another viewer keeps the strip", () => {
    register();
    shadowed = true;
    expect(S.sourceInfo(source([leaf], "other")).walls).toHaveLength(1);
  });
});

describe("countsForLean", () => {
  const mural = () => wallEdge(wall("M", 1, 11), -500, 60, 500, 60, { sight: 0, move: 0 });

  it("a wall its provider counts pulls the eye's lean point and throws no strip", () => {
    P.registerProvider(CLIENT, { countsForLean: id => id === "M" });
    const info = S.sourceInfo(source([mural()]));
    expect(info.walls).toHaveLength(0);
    expect(info.lean.y).toBeGreaterThan(30);
  });
  it("with no provider a wall that stops nothing leaves the eye at the centre", () => {
    expect(S.sourceInfo(source([mural()])).lean.y).toBe(0);
  });
});
