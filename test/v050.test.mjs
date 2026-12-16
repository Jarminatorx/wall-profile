// 0.5.0: Proximity and Reverse Proximity sight walls follow the same rules as
// Normal walls wherever Foundry says they block this viewer.
import { createRequire } from "node:module";
import { Token, wall, wallEdge, sweep, reach, ok, near, done } from "./stubs.mjs";
globalThis.ClipperLib = createRequire(import.meta.url)("clipper-lib");
const { seeUnder, isPlainWall } = await import("../see-under.js");
const S = await import("../shadow-strips.js");

const o = { x: 0, y: 0 };
const PROX = 30, REVERSE = 40;
// A raised wall 8..30, 200 px away; eye 20 sees under it to 200 * 20 / 12.
const raised = (sight, threshold) => wallEdge(wall(`r${sight}-${threshold}`, 8, 30), -100, 200, 100, 200, { sight, threshold: { sight: threshold } });

let poly = sweep(o, new Token(20), [raised(PROX, 100)]);
seeUnder(poly);
ok(near(reach(o, 90, poly.edges), 200 * 20 / 12), "Proximity wall, viewer beyond its distance (it blocks): seen under like a Normal wall");
poly = sweep(o, new Token(20), [raised(PROX, 300)]);
ok(seeUnder(poly) === 0, "Proximity wall, viewer within its distance (sight passes): left as Foundry has it");
poly = sweep(o, new Token(20), [raised(REVERSE, 300)]);
seeUnder(poly);
ok(near(reach(o, 90, poly.edges), 200 * 20 / 12), "Reverse Proximity, viewer within its distance (it blocks): seen under");
poly = sweep(o, new Token(20), [raised(REVERSE, 100)]);
ok(seeUnder(poly) === 0, "Reverse Proximity, viewer beyond (sight passes): left alone");
ok(!isPlainWall(wallEdge(wall("g", 8, 30), -100, 200, 100, 200, { sight: 10 }), o), "Limited (glass) keeps the plain height band");

// Strips: a 3 ft Proximity wall, eye 6
function source(edges) {
  const los = { origin: { ...o }, getBounds: () => ({ x: -2000, y: -2000, width: 4000, height: 4000 }), level: { id: `L${Math.random()}`, elevation: { base: 0 } }, edges: new Set(), config: { externalRadius: 0 } };
  los.level.edges = { getEdges: () => new Set(edges) };
  return { object: new Token(6, 0), los, shape: { points: [] }, light: { points: [] }, hasActiveLayer: true };
}
const low = (sight, threshold) => wallEdge(wall(`l${sight}-${threshold}`, null, 3), -500, 200, 500, 200, { sight, threshold: { sight: threshold } });
ok(S.sourceInfo(source([low(PROX, 100)])).walls.length === 1, "low Proximity wall that blocks this viewer: strip");
ok(S.sourceInfo(source([low(PROX, 300)])).walls.length === 0, "low Proximity wall this viewer sees through: no strip");
ok(S.sourceInfo(source([low(REVERSE, 300)])).walls.length === 1 && S.sourceInfo(source([low(REVERSE, 100)])).walls.length === 0, "Reverse Proximity: strip only within its distance");
// External radius counts as core counts it
const r = source([low(PROX, 180)]); r.los.config.externalRadius = 50;
ok(S.sourceInfo(r).walls.length === 0, "external radius: a viewer within reach of the threshold sees through");

// Slow Doors pieces keep the wall's sense: a Proximity door's piece follows the same rule
const piece = (threshold) => Object.assign(wallEdge(null, -50, 200, 50, 200, { id: `slow-doors-d-leafA-${threshold}`, sight: PROX, threshold: { sight: threshold } }), { slowDoorsPieceBounds: { bottom: 0, top: 3 } });
ok(S.sourceInfo(source([piece(100)])).walls.length === 1 && S.sourceInfo(source([piece(300)])).walls.length === 0, "Slow Doors piece of a Proximity door: strip only when it blocks");
done();
