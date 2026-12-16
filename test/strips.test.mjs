// (2) Shadow strips behind walls lower than the eye: geometry, the cut drawn
// into the vision mask, and tokens hidden in a strip.
import { createRequire } from "node:module";
import { Token, AmbientLight, mods, settings, wall, wallEdge, ok, near, done } from "./stubs.mjs";
globalThis.ClipperLib = createRequire(import.meta.url)("clipper-lib");
const g = await import("../geometry.js");
const S = await import("../shadow-strips.js");

// --- the band behind a wall
let band = g.shadowBand(6, 0, -Infinity, 3);
ok(band && band.kNear === 1 && near(band.kFar, 2), "eye 6 over a 3 ft wall on the floor: hidden from the wall to 2 x its distance");
band = g.shadowBand(56, 0, -Infinity, 3);
ok(near(band.kFar, 56 / 53), "eye 56 over a 3 ft wall: a thin strip, 1.057 x");
band = g.shadowBand(56, 0, 10, 20);
ok(near(band.kNear, 56 / 46) && near(band.kFar, 56 / 36), "eye 56 over a partition 10-20: floor seen under it to 1.22 x, hidden from there to 1.56 x");
ok(near(295 * band.kNear, 359.1, 1e-3) && near(295 * band.kFar, 458.9, 1e-3), "a 50 ft token with the partition 295 px away: hidden band 359..459 px");
ok(g.shadowBand(16, 0, 10, 20) === null, "eye inside the band: no strip (the wall blocks; see-under's case)");
ok(g.shadowBand(3, 0, -Infinity, 3) === null && g.shadowBand(2, 0, -Infinity, 3) === null, "eye at or below the top: no strip (the wall blocks)");
ok(g.shadowBand(10, 5, -Infinity, 4) === null, "a wall no taller than the floor: no strip");

// --- token hiding: the 3D test (eye 6, a 3 ft wall 200 px ahead)
const o = { x: 0, y: 0 };
const low = { a: { x: -500, y: 200 }, b: { x: 500, y: 200 }, bottom: -Infinity, top: 3 };
// 300 px out the line over the wall is at 6 - 3 / (2/3) = 1.5 ft
ok(g.hiddenBehind(o, 6, low, { x: 0, y: 300 }, 0, 1) === true, "a 1 ft token 300 px out: under the line of sight (1.5 ft there): hidden");
ok(g.hiddenBehind(o, 6, low, { x: 0, y: 300 }, 0, 6) === false, "a 6 ft token there: its top rises above the line: seen");
ok(g.hiddenBehind(o, 6, low, { x: 0, y: 450 }, 0, 1) === false, "past the strip (2 x 200 = 400): seen");
ok(g.hiddenBehind(o, 6, low, { x: 0, y: 150 }, 0, 1) === false, "on the viewer's side of the wall: seen");
ok(g.hiddenBehind(o, 6, low, { x: 900, y: 300 }, 0, 1) === false, "off past the wall's end: seen");
// A partition 10-20, eye 56, 295 px ahead
const part = { a: { x: -500, y: 295 }, b: { x: 500, y: 295 }, bottom: 10, top: 20 };
ok(g.hiddenBehind(o, 56, part, { x: 0, y: 400 }, 0, 6) === true, "partition: a 6 ft token at 400 (in 359..459): hidden");
ok(g.hiddenBehind(o, 56, part, { x: 0, y: 400 }, 0, 8) === false, "an 8 ft one there: its top above the line over (7.2 ft): seen");
ok(g.hiddenBehind(o, 56, part, { x: 0, y: 340 }, 0, 6) === false, "at 340 (before 359): its feet below the line under the partition: seen under it");

// --- a vision source with walls around it
const box = { x: -2000, y: -2000, width: 4000, height: 4000 };
const square = [-2000, -2000, 2000, -2000, 2000, 2000, -2000, 2000];
const stone = wallEdge(wall("stone", null, 3), -500, 200, 500, 200);
const tall = wallEdge(wall("tall", null, 20), -500, -300, 500, -300);
const partition = wallEdge(wall("part", 10, 20), -500, 600, 500, 600);
const sd = wallEdge(wall("sd", null, 3), -500, 250, 500, 250, { id: "slow-doors-x-lintel0" });
const all = [stone, tall, partition, sd];
function source(eye, edges = all) {
  const token = new Token(eye);
  const los = { origin: { ...o }, getBounds: () => box, level: { edges: { getEdges: () => new Set(edges) } } };
  return { object: token, los, shape: { points: [...square] }, light: { points: [...square] }, hasActiveLayer: true };
}
let src = source(6);
let info = S.sourceInfo(src);
ok(info.walls.map(w => w.id).join() === "stone", "eye 6: a strip only behind the 3 ft wall (the 20 ft wall blocks, the eye is under the partition, Slow Doors' edge left alone)");
src = source(56);
info = S.sourceInfo(src);
ok(info.walls.map(w => w.id).sort().join() === "part,stone,tall", "eye 56: strips behind every wall it looks over");
ok(S.sourceInfo(src) === info, "cached on the source's line-of-sight polygon");
settings.enabled = false;
ok(S.sourceInfo(source(56)) === null, "module off: no strips");
settings.enabled = true;
canvas.scene.flags["wall-profile"] = { advancedVision: false };
ok(S.sourceInfo(source(56)) === null, "Advanced Vision off: no strips");
canvas.scene.flags["wall-profile"] = {};
ok(S.sourceInfo({ ...source(56), object: new AmbientLight(56) }) === null, "only tokens' vision");

// --- the cut
const area = flat => { let s = 0; for (let i = 0; i < flat.length; i += 2) { const j = (i + 2) % flat.length; s += flat[i] * flat[j + 1] - flat[j] * flat[i + 1]; } return Math.abs(s) / 2; };
const inside = (flat, x, y) => { let c = false; for (let i = 0, j = flat.length - 2; i < flat.length; j = i, i += 2) { const xi = flat[i], yi = flat[i + 1], xj = flat[j], yj = flat[j + 1]; if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c; } return c; };
const visible = (pieces, x, y) => pieces.some(p => inside(p.outer, x, y) && !p.holes.some(h => inside(h, x, y)));
const pieces6 = S.cutPolygon(square, S.stripQuads(S.sourceInfo(source(6))), o);
ok(pieces6 && !visible(pieces6, 0, 300) && !visible(pieces6, 200, 350), "eye 6: the floor 200..400 px behind the 3 ft wall is cut out");
ok(visible(pieces6, 0, 150) && visible(pieces6, 0, 450) && visible(pieces6, 0, -1000), "in front of it, past the strip, behind the viewer: still drawn");
const quad = S.stripQuads(S.sourceInfo(source(6)))[0];
// Sampled on a grid: drawn exactly where the shape is and the strip isn't.
let wrong = 0;
for (let x = -1990; x < 2000; x += 37) for (let y = -1990; y < 2000; y += 41) if (visible(pieces6, x, y) === inside(quad, x, y)) wrong++;
ok(wrong === 0, `cut into sectors around the eye: drawn exactly where the shape is and the strip isn't (${wrong} wrong of ~10000 samples)`);
const whole = S.cutPolygon(square, [quad]);
ok(near(whole.reduce((s, p) => s + area(p.outer) - p.holes.reduce((t, h) => t + area(h), 0), 0), 4000 * 4000 - area(quad), 1e-6), "in one piece (no eye given): exactly shape minus strip");
const pieces56 = S.cutPolygon(square, S.stripQuads(S.sourceInfo(source(56))), o);
ok(!visible(pieces56, 0, 205) && visible(pieces56, 0, 215), "eye 56: a thin strip behind the 3 ft wall (200..211)");
ok(visible(pieces56, 0, 700) && !visible(pieces56, 0, 800) && visible(pieces56, 0, 940), "eye 56: floor seen under the partition (600..730), hidden 730..933, seen again past it");
ok(S.cutPolygon(square, []) === null && S.cutPolygon(square, [[5000, 5000, 5100, 5000, 5100, 5100, 5000, 5100]]) === null, "nothing cut: null (drawn as is)");
ok(S.cutPolygon(square, S.stripQuads(S.sourceInfo(source(56))), o, null) === null, "no Clipper: drawn as is");

// --- overlapping strips (0.2.1): the house corner and the partition meeting the side wall
// A strip's corners run one way round or the other depending on which end of
// its wall is "a"; where two strips with opposite turns overlapped, Clipper's
// non-zero rule cancelled them and the overlap showed as seen.
{
  const eye = { x: 490, y: 722 };
  const westQ = g.stripQuad(eye, { x: 1083, y: 387 }, { x: 1083, y: 903 }, 1, 56 / 36);
  const northQ = g.stripQuad(eye, { x: 1083, y: 387 }, { x: 1600, y: 387 }, 1, 56 / 36);
  const northRev = g.stripQuad(eye, { x: 1600, y: 387 }, { x: 1083, y: 387 }, 1, 56 / 36);
  const big = [0, 0, 3000, 0, 3000, 2000, 0, 2000];
  for (const [name, quads] of [["same turn", [westQ, northQ]], ["opposite turns", [westQ, northRev]]]) {
    for (const origin of [eye, null]) {
      const pieces = S.cutPolygon(big, quads, origin);
      ok(!visible(pieces, 1300, 300), `${name}${origin ? "" : ", one piece"}: just outside the house's north-west corner, behind the west wall and the north wall: hidden`);
      ok(!visible(pieces, 1200, 600) && !visible(pieces, 1500, 300) && visible(pieces, 1500, 600), `${name}${origin ? "" : ", one piece"}: each strip hidden on its own; the house's far side seen`);
    }
  }
}

// --- drawing into the vision mask
class Gfx {
  constructor(name) { this.name = name; this.log = []; }
  drawShape(s) { this.log.push(["shape", s]); return this; }
  drawPolygon(p) { this.log.push(["poly", p.length]); return this; }
  beginHole() { this.log.push(["hole"]); return this; }
  endHole() { this.log.push(["endHole"]); return this; }
}
const vision = { sight: new Gfx("sight"), light: { mask: new Gfx("mask") } };
const viewer = source(6), other = source(6, []);
canvas.effects = { visionSources: new Map([["a", viewer], ["b", other]]) };
const core = function () {   // what V14's refreshVisibility does per vision source
  for (const s of canvas.effects.visionSources.values()) { this.vision.sight.drawShape(s.shape); this.vision.light.mask.drawShape(s.light); }
  return "drawn";
};
const visibility = { vision };
ok(S.refreshVisibilityWrapper.call(visibility, core.bind(visibility)) === "drawn", "WRAPPER: calls through and returns its result");
const sightLog = vision.sight.log.map(e => e[0]).join(" ");
ok(/^poly( poly| hole| endHole)* shape$/.test(sightLog), `the viewer's shape is drawn as pieces (shape minus strips); the other viewer's shape as is (${sightLog})`);
ok(vision.sight.log.at(-1)[1] === other.shape, "the viewer without strips: its own shape, whole (so it still shows floor the first one can't see)");
ok(vision.light.mask.log.filter(e => e[0] === "poly").length === vision.sight.log.filter(e => e[0] === "poly").length, "the light perception mask is cut the same way");
// A strip wholly inside one sector's slice comes out as a hole in it.
const holeQuad = [[-310, 1450, -210, 1450, -210, 1520, -310, 1520]];   // bearings 98-102 deg, inside the 90-112.5 sector
const holed = S.cutPolygon(square, holeQuad, o);
ok(holed.some(p => p.holes.length === 1) && !visible(holed, -260, 1485) && visible(holed, -260, 1400), "a strip inside a slice: drawn as a hole");
ok(!Object.hasOwn(vision.sight, "drawShape") && !Object.hasOwn(vision.light.mask, "drawShape"), "drawShape restored afterwards");
// A Graphics without holes: drawn as is
const plain = { sight: { log: [], drawShape(s) { this.log.push(s); return this; }, drawPolygon() { throw new Error("no"); } }, light: { mask: new Gfx("m2") } };
S.refreshVisibilityWrapper.call({ vision: plain }, core.bind({ vision: plain }));
ok(plain.sight.log[0] === viewer.shape, "no beginHole: the shape drawn as it was (the plain height band)");
// Module off: untouched
settings.enabled = false;
const v2 = { sight: new Gfx("s"), light: { mask: new Gfx("m") } };
S.refreshVisibilityWrapper.call({ vision: v2 }, core.bind({ vision: v2 }));
ok(v2.sight.log.every(e => e[0] === "shape"), "module off: shapes drawn as they are");
settings.enabled = true;

// --- tokens in a strip
const pt = (x, y) => ({ point: { x, y } });
const shorty = new Token(1, 0), person = new Token(6, 0);
ok(S.tokenHidden(viewer, shorty, { x: 0, y: 300 }) === true && S.tokenHidden(viewer, person, { x: 0, y: 300 }) === false, "eye 6: a 1 ft token in the strip is hidden, a 6 ft one isn't");
const dm = { walls: true };
ok(S.testLOSWrapper.call(dm, () => true, viewer, {}, shorty, pt(0, 300)) === false, "_testLOS WRAPPER: in sight per Foundry, hidden in the strip: not seen");
ok(S.testLOSWrapper.call(dm, () => true, viewer, {}, person, pt(0, 300)) === true, "a tall enough token: seen");
ok(S.testLOSWrapper.call(dm, () => false, viewer, {}, person, pt(0, 300)) === false, "not in Foundry's sight: stays unseen");
ok(S.testLOSWrapper.call({ walls: false }, () => true, viewer, {}, shorty, pt(0, 300)) === true, "a detection mode that ignores walls: untouched");
ok(S.testLOSWrapper.call(dm, () => true, viewer, {}, { document: { elevation: 0 } }, pt(0, 300)) === true, "not a token (a note, a light): untouched");
let calls = 0;
S.testLOSWrapper.call(dm, () => { calls++; return true; }, viewer, {}, shorty, pt(0, 300));
ok(calls === 1, "always calls through");
done();
