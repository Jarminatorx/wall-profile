// 0.5.0: Proximity and Reverse Proximity sight walls follow the same rules as
// Normal walls wherever Foundry says they block this viewer.
import { describe, it, expect } from "vitest";
import { createRequire } from "node:module";
import { Token, wall, wallEdge, ownedEdge, sweep, reach } from "./stubs.mjs";
globalThis.ClipperLib = createRequire(import.meta.url)("clipper-lib");
const { seeUnder } = await import("../../scripts/vision/see-under.js");
const { isPlainWall } = await import("../../scripts/height-model/edges.js");
const S = await import("../../scripts/vision/shadow-strips.js");

const o = { x: 0, y: 0 };
const PROX = 30, REVERSE = 40;
// A raised wall 8..30, 200 px away; eye 20 sees under it to 200 * 20 / 12.
const raised = (sight, threshold) => wallEdge(wall(`r${sight}-${threshold}`, 8, 30), -100, 200, 100, 200, { sight, threshold: { sight: threshold } });

describe("sight walls", () => {
  it("Proximity wall, viewer beyond its distance (it blocks): seen under like a Normal wall", () => {
    const poly = sweep(o, new Token(20), [raised(PROX, 100)]);
    seeUnder(poly);
    expect(reach(o, 90, poly.edges)).toBeNear(200 * 20 / 12);
  });
  it("Proximity wall, viewer within its distance (sight passes): left as Foundry has it", () => {
    const poly = sweep(o, new Token(20), [raised(PROX, 300)]);
    expect(seeUnder(poly)).toBe(0);
  });
  it("Reverse Proximity, viewer within its distance (it blocks): seen under", () => {
    const poly = sweep(o, new Token(20), [raised(REVERSE, 300)]);
    seeUnder(poly);
    expect(reach(o, 90, poly.edges)).toBeNear(200 * 20 / 12);
  });
  it("Reverse Proximity, viewer beyond (sight passes): left alone", () => {
    const poly = sweep(o, new Token(20), [raised(REVERSE, 100)]);
    expect(seeUnder(poly)).toBe(0);
  });
  it("Limited (glass) keeps the plain height band", () => {
    expect(isPlainWall(wallEdge(wall("g", 8, 30), -100, 200, 100, 200, { sight: 10 }), o)).toBeFalsy();
  });
});

// Strips: a 3 ft Proximity wall, eye 6
function source(edges) {
  const los = { origin: { ...o }, getBounds: () => ({ x: -2000, y: -2000, width: 4000, height: 4000 }), level: { id: `L${Math.random()}`, elevation: { base: 0 } }, edges: new Set(), config: { externalRadius: 0 } };
  los.level.edges = { getEdges: () => new Set(edges) };
  return { object: new Token(6, 0), los, shape: { points: [] }, light: { points: [] }, hasActiveLayer: true };
}
const low = (sight, threshold) => wallEdge(wall(`l${sight}-${threshold}`, null, 3), -500, 200, 500, 200, { sight, threshold: { sight: threshold } });

const piece = (threshold) => ownedEdge(wallEdge(null, -50, 200, 50, 200, { id: `slow-doors-d-leafA-${threshold}`, sight: PROX, threshold: { sight: threshold } }), { bottom: 0, top: 3, role: "piece" });

describe("strips", () => {
  it("low Proximity wall that blocks this viewer: strip", () => {
    expect(S.sourceInfo(source([low(PROX, 100)])).walls).toHaveLength(1);
  });
  it("low Proximity wall this viewer sees through: no strip", () => {
    expect(S.sourceInfo(source([low(PROX, 300)])).walls).toHaveLength(0);
  });
  it("Reverse Proximity: strip only within its distance", () => {
    expect(S.sourceInfo(source([low(REVERSE, 300)])).walls).toHaveLength(1);
    expect(S.sourceInfo(source([low(REVERSE, 100)])).walls).toHaveLength(0);
  });
  // External radius counts as core counts it
  it("external radius: a viewer within reach of the threshold sees through", () => {
    const r = source([low(PROX, 180)]); r.los.config.externalRadius = 50;
    expect(S.sourceInfo(r).walls).toHaveLength(0);
  });
  // Slow Doors pieces keep the wall's sense: a Proximity door's piece follows the same rule
  it("Slow Doors piece of a Proximity door: strip only when it blocks", () => {
    expect(S.sourceInfo(source([piece(100)])).walls).toHaveLength(1);
    expect(S.sourceInfo(source([piece(300)])).walls).toHaveLength(0);
  });
});
