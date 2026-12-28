// Walls on ground another module knows: standingBounds and groundBehind.
import { describe, it, expect, afterEach } from "vitest";
import { createRequire } from "node:module";
import { Token, settings, wall, wallEdge, sweep, reach } from "./stubs.mjs";
globalThis.ClipperLib = createRequire(import.meta.url)("clipper-lib");
const S = await import("../../scripts/vision/shadow-strips.js");
const { seeUnder } = await import("../../scripts/vision/see-under.js");
const P = await import("../../scripts/height-model/providers.js");
const H = await import("../../scripts/height-model/heights.js");
const { edgesChanged } = await import("../../scripts/height-model/registry.js");

const CLIENT = "some-terrain", o = { x: 0, y: 0 };
const box = { x: -2000, y: -2000, width: 4000, height: 4000 };
const level = base => ({ id: "L1", elevation: { base } });
const edge = w => wallEdge(w, -500, 200, 500, 200);
function source(w, eye = 65, base = 0) {
  const los = { origin: { ...o }, config: {}, getBounds: () => box, level: { ...level(base), edges: { getEdges: () => new Set([edge(w)]) } } };
  return { object: new Token(eye), los };
}
const strip = src => S.sourceInfo(src).walls[0];
const onGround = height => (w, b) => ({ bottom: b.bottom + height, top: b.top + height });

afterEach(() => {
  P.registerProvider(CLIENT, {});
  delete settings.defaultWallHeight;
});

describe("groundBehind: where a strip ends", () => {
  it("no provider, or one with no answer: the level's floor", () => {
    expect(strip(source(wall("w", null, 30))).kFar).toBeNear(65 / 35);
    P.registerProvider(CLIENT, { groundBehind: () => null });
    expect(strip(source(wall("w", null, 30))).kFar).toBeNear(65 / 35);
  });
  it("on a 20 ft plateau: 45 / 35, not 65 / 35", () => {
    P.registerProvider(CLIENT, { groundBehind: () => 20 });
    expect(strip(source(wall("w", null, 30))).kFar).toBeNear(45 / 35);
  });
  it("is asked with the eye, the wall and the height the line passes it at", () => {
    let asked = null;
    P.registerProvider(CLIENT, { groundBehind: q => { asked = q; return 20; } });
    strip(source(wall("w", null, 30)));
    expect(asked).toMatchObject({ o, a: { x: -500, y: 200 }, b: { x: 500, y: 200 }, eye: 65, height: 30, level: { id: "L1" } });
  });
  it("is not asked about a line that never comes down", () => {
    let asked = 0;
    P.registerProvider(CLIENT, { groundBehind: () => { asked++; return 0; } });
    S.sourceInfo(source(wall("w", null, 80)));
    expect(asked).toBe(0);
  });
  it("seeing under a raised wall reaches the ground, not the floor", () => {
    P.registerProvider(CLIENT, { groundBehind: () => 5 });
    const poly = sweep(o, new Token(15), [edge(wall("w", 10, 20))]);
    seeUnder(poly);
    expect(reach(o, 90, poly.edges)).toBeNear(200 * (15 - 5) / (15 - 10));
  });
  it("a changed answer counts once edgesChanged is called", () => {
    let ground = 0;
    P.registerProvider(CLIENT, { groundBehind: () => ground });
    const src = source(wall("w", null, 30));
    expect(strip(src).kFar).toBeNear(65 / 35);
    ground = 20;
    edgesChanged();
    expect(strip(src).kFar).toBeNear(45 / 35);
  });
});

describe("standingBounds: where a wall is", () => {
  it("a 10 ft wall on 20 ft ground blocks and shades up to 30; its own heights stay 10", () => {
    P.registerProvider(CLIENT, { standingBounds: onGround(20) });
    const w = wall("w", null, 10);
    expect(H.sweepBounds(w)).toEqual({ bottom: -Infinity, top: 30 });
    expect(H.effectiveWallBounds(w)).toEqual({ bottom: -Infinity, top: 10 });
    expect(strip(source(w)).top).toBe(30);
    expect(sweep(o, new Token(25), [edge(w)]).edges.size).toBe(1);
    expect(sweep(o, new Token(35), [edge(w)]).edges.size).toBe(0);
  });
  it("a raised wall is seen under at its real bottom", () => {
    P.registerProvider(CLIENT, { standingBounds: onGround(20), groundBehind: () => 20 });
    const poly = sweep(o, new Token(35), [edge(wall("w", 10, 20))]);
    expect(poly.edges.size).toBe(1);
    seeUnder(poly);
    expect(reach(o, 90, poly.edges)).toBeNear(200 * (35 - 20) / (35 - 30));
  });
  it("Default Wall Height is not raised by the level's floor and the ground both", () => {
    settings.defaultWallHeight = 10;
    P.registerProvider(CLIENT, { standingBounds: onGround(40) });
    expect(H.sweepBounds(wall("w", null, null), level(20)).top).toBe(50);
    P.registerProvider(CLIENT, { standingBounds: () => null });
    expect(H.sweepBounds(wall("w", null, null), level(20)).top).toBe(30);
  });
  it("an answer that is no pair of bounds, or an error, is left out", () => {
    const w = wall("w", null, 10), error = console.error;
    for (const bad of [{}, { bottom: 5 }, { bottom: NaN, top: 3 }, { bottom: 9, top: 3 }, 20]) {
      P.registerProvider(CLIENT, { standingBounds: () => bad });
      expect(H.sweepBounds(w).top).toBe(10);
    }
    console.error = () => {};
    try {
      P.registerProvider(CLIENT, { standingBounds: () => { throw new Error("broken"); } });
      expect(H.sweepBounds(w).top).toBe(10);
    } finally { console.error = error; }
  });
});
