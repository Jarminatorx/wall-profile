// (1) Seeing under raised walls: the per-viewer push in the sight sweep.
import { Edge, Token, AmbientLight, mods, settings, wall, wallEdge, sweep, reach, ok, near, done } from "./stubs.mjs";
const { seeUnder, identifyEdgesWrapper, sweepEye } = await import("../see-under.js");

const o = { x: 0, y: 0 };
// A raised partition 200 px straight ahead (+y), bottom 10, top 20; floor 0.
const W = wall("w1", 10, 20);
const shared = wallEdge(W, -100, 200, 100, 200);
const sharedA = { ...shared.a }, sharedB = { ...shared.b };

// --- eye inside the band, above the bottom: sees under to k x distance
let poly = sweep(o, new Token(15), [shared]);
ok(poly.edges.size === 1, "Wall Height keeps the wall for an eye inside its band");
ok(near(reach(o, 90, poly.edges), 200), "before: the wall stops sight at 200");
ok(seeUnder(poly) === 1, "eye 15: the wall is moved");
ok(near(reach(o, 90, poly.edges), 600), `eye 15, bottom 10, floor 0: sees the floor out to 3 x 200 = 600 (${reach(o, 90, poly.edges)})`);
const slant = Math.atan2(200, 80) * 180 / Math.PI, d = Math.hypot(80, 200);
ok(near(reach(o, slant, poly.edges), 3 * d), "a slanted line of sight under the wall also reaches 3 x its distance");
ok(reach(o, 0, poly.edges) === Infinity, "nothing added off to the side (the push keeps the wall's bearings)");
const moved = [...poly.edges][0];
ok(moved.id === "w1" && moved.object === W && moved.sight === 20 && moved.move === 20 && moved.direction === shared.direction, "the moved edge keeps id, wall, senses and direction");
ok(shared.a.x === sharedA.x && shared.a.y === sharedA.y && shared.b.x === sharedB.x && shared.b.y === sharedB.y, "the shared edge is never touched");

// Higher eye: less far (k = 18 / 8)
poly = sweep(o, new Token(18), [shared]); seeUnder(poly);
ok(near(reach(o, 90, poly.edges), 200 * 18 / 8), "eye 18: 2.25 x 200, nearer as the eye rises");

// --- eye below the bottom: Wall Height's own result (not in the sweep: sees under everything)
poly = sweep(o, new Token(8), [shared]);
ok(poly.edges.size === 0 && seeUnder(poly) === 0, "eye 8 below the bottom 10: Wall Height drops the wall, nothing for us to do");
// Even if it were there, no push from below.
poly = sweep(o, new Token(8), []); poly.edges.add(shared.clone());
ok(seeUnder(poly) === 0 && near(reach(o, 90, poly.edges), 200), "eye below the bottom never pushes");

// --- eye exactly at the bottom: Wall Height blocks (b >= bottom), we leave it
poly = sweep(o, new Token(10), [shared]);
ok(seeUnder(poly) === 0 && near(reach(o, 90, poly.edges), 200), "eye at the bottom: Wall Height's result");

// --- eye above the top: Wall Height's own result (sees over)
poly = sweep(o, new Token(25), [shared]);
ok(poly.edges.size === 0 && seeUnder(poly) === 0, "eye above the top: Wall Height's own result");

// --- Advanced Vision off / Wall Height off / module off: untouched
canvas.scene.flags["wall-profile"] = { advancedVision: false };
poly = sweep(o, new Token(15), [shared]);
ok(seeUnder(poly) === 0 && near(reach(o, 90, poly.edges), 200), "Advanced Vision off: untouched (the wall blocks at every height)");
canvas.scene.flags["wall-profile"] = { advancedVision: true };
mods.get("wall-height").active = false;
poly = sweep(o, new Token(15), [shared]);
ok(seeUnder(poly) === 0 && near(reach(o, 90, poly.edges), 200), "Wall Height not active: untouched");
mods.get("wall-height").active = true;
settings.enabled = false;
poly = sweep(o, new Token(15), [shared]);
ok(seeUnder(poly) === 0, "world setting off: untouched");
settings.enabled = true;

// --- only a token's sight sweep
poly = sweep(o, new Token(15), [shared], { type: "move" });
ok(seeUnder(poly) === 0, "movement sweep: untouched");
poly = sweep(o, new Token(15), [shared], { type: "light" });
ok(seeUnder(poly) === 0, "light sweep: untouched");
const lamp = new AmbientLight(15); lamp.b = lamp.t = 15;
poly = sweep(o, lamp, [shared]);
ok(seeUnder(poly) === 0, "a sight sweep from something that isn't a token: untouched");
ok(sweepEye(sweep(o, new Token(15), [shared])) === 15, "the eye is Wall Height's span (losHeight)");

// --- edges we leave alone
const leftAlone = [
  ["Slow Doors id", wallEdge(W, -100, 200, 100, 200, { id: "slow-doors-lintel-1" })],
  ["Slow Doors piece bounds", Object.assign(wallEdge(W, -100, 200, 100, 200), { slowDoorsPieceBounds: { bottom: 10, top: 20 } })],
  ["Slow Doors reveal", Object.assign(wallEdge(W, -100, 200, 100, 200), { slowDoorsReveal: {} })],
  ["Slow Doors light", Object.assign(wallEdge(W, -100, 200, 100, 200), { slowDoorsLight: true })],
  ["Penumbra heightBounds", Object.assign(wallEdge(W, -100, 200, 100, 200), { heightBounds: { bottom: 10, top: 20 } })],
  ["limited sight", wallEdge(W, -100, 200, 100, 200, { sight: 10 })],
  ["no wall (boundary / Heightmaps edge)", wallEdge(null, -100, 200, 100, 200, { id: "heightmap-elevation:sight:0" })]
];
// Foundry's sweep clones drop markers but keep the id: markers checked on the
// edge itself, ids on clones too.
for (const [name, e] of leftAlone) {
  poly = sweep(o, new Token(15), []); poly.edges.add(e.id?.startsWith("slow-doors-") ? e.clone() : e);
  ok(seeUnder(poly) === 0 && near(reach(o, 90, poly.edges), 200), `left alone: ${name}`);
}
// Walls with no raised bottom
for (const [name, b] of [["no bottom", null], ["bottom on the floor", 0], ["sunk below the floor", -5]]) {
  const w = wall(`w-${name}`, b, 20);
  poly = sweep(o, new Token(15), [wallEdge(w, -100, 200, 100, 200)]);
  ok(seeUnder(poly) === 0, `${name}: nothing to see under`);
}

// --- crossings: the pushed wall crosses a side wall that runs away from the viewer
const side = wallEdge(wall("w2", null, null), 50, 100, 50, 900);
Edge.identifyEdgeIntersections([shared, side], "L1");   // what CanvasEdges knows: they cross at (50, 200)
poly = sweep(o, new Token(15), [shared, side]);
seeUnder(poly);
const movedEdge = [...poly.edges].find(e => e.id === "w1"), sideCopy = [...poly.edges].find(e => e.id === "w2");
const xs = movedEdge.intersections.L1 ?? [];
ok(xs.length === 1 && xs[0].edge.id === "w2" && near(xs[0].intersection.x, 50) && near(xs[0].intersection.y, 600), "the pushed wall's crossing with the side wall is known to the sweep");
const sx = sideCopy.intersections.L1 ?? [];
ok(sx.length === 1 && near(sx[0].intersection.y, 600), "the side wall's copy: the old crossing at y 200 gone, the new one at 600");
ok(side.intersections.L1.length === 1 && near(side.intersections.L1[0].intersection.y, 200) && near(shared.intersections.L1[0].intersection.y, 200), "the shared edges' crossings are untouched");
ok(near(reach(o, Math.atan2(400, 60) * 180 / Math.PI, poly.edges), Math.hypot(50, 50 * 400 / 60)), "under the raised wall toward the side wall: the side wall still stops sight");
shared.intersections = {}; side.intersections = {};
// Several walls moved: only theirs worked out again, all of them right.
const many = Array.from({ length: 40 }, (_, i) => wallEdge(wall(`m${i}`, 10, 20), -100 + i * 2, 200, 100 + i * 2, 200 + i));
let callsBefore = Edge.calls.length;
poly = sweep(o, new Token(15), [...many, side]);
ok(seeUnder(poly) === 40 && Edge.calls.length === callsBefore, "40 moved: only the moved walls' crossings worked out (no full pass)");
ok([...poly.edges].find(e => e.id === "w2").intersections.L1?.length === 40, "and the side wall's copy knows all 40 new crossings");
const local = [...poly.edges].find(e => e.id === "m5").intersections.L1.map(x => `${x.edge.id}@${x.intersection.x.toFixed(3)},${x.intersection.y.toFixed(3)}`).sort().join(" ");
Edge.identifyEdgeIntersections(poly.edges, "L1");
const full = [...poly.edges].find(e => e.id === "m5").intersections.L1.map(x => `${x.edge.id}@${x.intersection.x.toFixed(3)},${x.intersection.y.toFixed(3)}`).sort().join(" ");
ok(local === full, "the local crossings match Foundry's full pass");
// Very many: the whole sweep's crossings in one go, on its level.
const lots = Array.from({ length: 1300 }, (_, i) => wallEdge(wall(`n${i}`, 10, 20), -100 + i * 0.1, 200, 100 + i * 0.1, 200 + i * 0.01));
callsBefore = Edge.calls.length;
poly = sweep(o, new Token(15), lots);
const nMoved = seeUnder(poly);
ok(nMoved === 1300 && Edge.calls.length === callsBefore + 1 && Edge.calls.at(-1).level === "L1", `1300 moved: one full crossing pass on the sweep's level (${nMoved}, ${Edge.calls.length - callsBefore})`);
ok(near(reach(o, 90, poly.edges), 600), "straight on, still 600");

// --- pushed past everything the sweep can see: dropped
poly = sweep(o, new Token(10.001), [shared], { box: { x: -500, y: -500, width: 1000, height: 1000 } });
ok(seeUnder(poly) === 1 && poly.edges.size === 0, "an eye just above the bottom sees the floor right out of the sweep's bounds: edge dropped");

// --- the wrapper always calls through and never throws
poly = sweep(o, new Token(15), [shared]);
let called = 0;
const r = identifyEdgesWrapper.call(poly, () => { called++; return "core"; });
ok(called === 1 && r === "core" && near(reach(o, 90, poly.edges), 600), "WRAPPER: calls through, returns its result, then pushes");
const broken = { origin: o, config: { type: "sight" }, get edges() { throw new Error("boom"); } };
let threw = false; try { identifyEdgesWrapper.call(broken, () => 1); } catch { threw = true; }
ok(!threw, "a failure inside leaves the sweep as Wall Height made it");
done();
