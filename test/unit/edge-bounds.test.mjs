import { describe, it, expect, afterEach } from "vitest";
import { settings, wall, wallEdge } from "./stubs.mjs";
const R = await import("../../height-model/registry.js");
const { makeApi } = await import("../../api.js");
const { clearSettingsCache } = await import("../../const.js");

const api = makeApi();
const FULL = { bottom: -Infinity, top: Infinity };
const loose = (id, extra = {}) => wallEdge(null, 0, 0, 100, 0, { id, ...extra });

afterEach(() => {
  R.clearEdges();
  delete settings.defaultWallHeight;
  clearSettingsCache();
  canvas.scene.flags = {};
});

describe("api.edgeBounds", () => {
  it("a registered edge: its registered bounds", () => {
    api.registerEdge("leaf", { bottom: 2, top: 8, role: "piece", wallId: "W1" });
    expect(api.edgeBounds(loose("leaf"))).toEqual({ bottom: 2, top: 8 });
  });
  it("a registered light copy: its registered bounds", () => {
    api.registerEdge("copy", { bottom: null, top: 8, role: "light" });
    expect(api.edgeBounds(loose("copy"))).toEqual({ bottom: -Infinity, top: 8 });
  });
  it("the registry wins over a marker on the edge", () => {
    api.registerEdge("slow-doors-W1-leaf0", { bottom: 0, top: 4, role: "piece" });
    const marked = Object.assign(loose("slow-doors-W1-leaf0"), { slowDoorsPieceBounds: { bottom: 0, top: 8 }, heightBounds: { bottom: 0, top: 8 } });
    expect(api.edgeBounds(marked)).toEqual({ bottom: 0, top: 4 });
  });
  it("an unregistered Slow Doors piece: its slowDoorsPieceBounds", () => {
    const marked = Object.assign(loose("slow-doors-W1-leaf0"), { slowDoorsPieceBounds: { bottom: null, top: 8 } });
    expect(api.edgeBounds(marked)).toEqual({ bottom: -Infinity, top: 8 });
  });
  it("an unregistered light copy: its heightBounds", () => {
    const marked = Object.assign(loose("slow-doors-W1-light0"), { slowDoorsLight: true, heightBounds: { bottom: 3, top: null } });
    expect(api.edgeBounds(marked)).toEqual({ bottom: 3, top: Infinity });
  });
  it("a wall's edge: the wall's stored bounds", () => {
    expect(api.edgeBounds(wallEdge(wall("w", 2, 10), 0, 0, 100, 0))).toEqual({ bottom: 2, top: 10 });
  });
  it("a wall with no top: Default Wall Height above the floor of the level named", () => {
    settings.defaultWallHeight = 10;
    const edge = wallEdge(wall("w", null, null), 0, 0, 100, 0);
    expect(api.edgeBounds(edge, { level: { elevation: { base: 20 } } })).toEqual({ bottom: -Infinity, top: 30 });
  });
  it("a wall's edge with the scene's Advanced Vision off: full height", () => {
    canvas.scene.flags = { "wall-profile": { advancedVision: false } };
    expect(api.edgeBounds(wallEdge(wall("w", 2, 10), 0, 0, 100, 0))).toEqual(FULL);
  });
  it("an edge with no wall, registration or marker: full height", () => {
    expect(api.edgeBounds(loose("boundary"))).toEqual(FULL);
  });
  it("answers with a copy: altering it changes nothing", () => {
    api.registerEdge("leaf", { bottom: 2, top: 8, role: "piece" });
    api.edgeBounds(loose("leaf")).top = 99;
    expect(api.edgeBounds(loose("leaf")).top).toBe(8);
  });
});

describe("api.sweepBounds", () => {
  const off = { flags: { "wall-profile": { advancedVision: false } } };
  it("a wall: its bounds as getWallBounds gives them", () => {
    expect(api.sweepBounds(wall("w", 2, 10))).toEqual({ bottom: 2, top: 10 });
  });
  it("Advanced Vision off in the wall's own scene: full height", () => {
    expect(api.sweepBounds({ flags: { "wall-profile": { bottom: 2, top: 10 } }, parent: off })).toEqual(FULL);
  });
  it("a wall that names no scene follows the viewed scene", () => {
    canvas.scene.flags = off.flags;
    expect(api.sweepBounds(wall("w", 2, 10))).toEqual(FULL);
  });
});

describe("api.blocks", () => {
  const bounds = { bottom: 0, top: 10 };
  it("a span within the bounds is stopped, ends included", () => {
    expect(api.blocks({ b: 0, t: 10 }, bounds)).toBe(true);
    expect(api.blocks({ b: 6, t: 6 }, bounds)).toBe(true);
  });
  it("a span that reaches above or below is not", () => {
    expect(api.blocks({ b: 6, t: 11 }, bounds)).toBe(false);
    expect(api.blocks({ b: -1, t: 6 }, bounds)).toBe(false);
  });
  it("full height stops every span", () => {
    expect(api.blocks({ b: -Infinity, t: Infinity }, FULL)).toBe(true);
  });
});

describe("api.edgeRole", () => {
  it("a registered edge: the role it was registered with", () => {
    api.registerEdge("copy", { bottom: 0, top: 8, role: "light" });
    expect(api.edgeRole(loose("copy"))).toBe("light");
  });
  it("the registry wins over a marker on the edge", () => {
    api.registerEdge("slow-doors-W1-leaf0", { bottom: 0, top: 4, role: "lintel" });
    expect(api.edgeRole(Object.assign(loose("slow-doors-W1-leaf0"), { slowDoorsPieceBounds: { bottom: 0, top: 8 } }))).toBe("lintel");
  });
  it("an unregistered Slow Doors piece or lintel: by its marker", () => {
    const marked = pb => Object.assign(loose("slow-doors-W1-leaf0"), { slowDoorsPieceBounds: pb });
    expect(api.edgeRole(marked({ bottom: 0, top: 8 }))).toBe("piece");
    expect(api.edgeRole(marked({ bottom: 8, top: null, lintel: true }))).toBe("lintel");
  });
  it("an unregistered edge with heightBounds: light", () => {
    expect(api.edgeRole(Object.assign(loose("slow-doors-W1-light0"), { slowDoorsLight: true, heightBounds: { bottom: 3, top: null } }))).toBe("light");
  });
  it("a wall's edge, and an edge with nothing: null", () => {
    expect(api.edgeRole(wallEdge(wall("w", 2, 10), 0, 0, 100, 0))).toBeNull();
    expect(api.edgeRole(loose("boundary"))).toBeNull();
  });
});
