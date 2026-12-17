// 0.3: floors at the level's base, roofs over Regions, tokens seen over a
// wall drawn above the fog, sector culling, the outline view.
import { createRequire } from "node:module";
import { Token, settings, wall, wallEdge, sweep, reach, ok, near, done } from "./stubs.mjs";
globalThis.ClipperLib = createRequire(import.meta.url)("clipper-lib");
const { floorAt } = await import("../floor.js");
const g = await import("../geometry.js");
const { seeUnder } = await import("../see-under.js");
const S = await import("../shadow-strips.js");
const Q = await import("../quality.js");

const o = { x: 0, y: 0 };
const box = { x: -2000, y: -2000, width: 4000, height: 4000 };
const square = [-2000, -2000, 2000, -2000, 2000, 2000, -2000, 2000];
const area = flat => { let s = 0; for (let i = 0; i < flat.length; i += 2) { const j = (i + 2) % flat.length; s += flat[i] * flat[j + 1] - flat[j] * flat[i + 1]; } return Math.abs(s) / 2; };
const inside = (flat, x, y) => { let c = false; for (let i = 0, j = flat.length - 2; i < flat.length; j = i, i += 2) { const xi = flat[i], yi = flat[i + 1], xj = flat[j], yj = flat[j + 1]; if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c; } return c; };
const visible = (pieces, x, y) => pieces.some(p => inside(p.outer, x, y) && !p.holes.some(h => inside(h, x, y)));
function source(eye, edges, level = { id: "L1", elevation: { base: 0 } }, elevation = 0) {
  const token = new Token(eye, elevation);
  const los = { origin: { ...o }, getBounds: () => box, level, edges: new Set(), level_: level };
  los.level.edges = { getEdges: () => new Set(edges) };
  return { object: token, los, shape: { points: [...square] }, light: { points: [...square] }, hasActiveLayer: true };
}

// --- (1) floors at the level's base
ok(floorAt({ level: { elevation: { base: 10 } } }) === 10, "floor: the level's base");
ok(floorAt({}) === 0 && floorAt({ level: { elevation: {} } }) === 0, "no level: 0");
ok(floorAt({ source: { los: { level: { elevation: { base: 30 } } } } }) === 30, "from a vision source's line of sight");
// see-under on an upper level: floor 10, partition 20..30, eye 26: k = 16 / 6
const W = wall("w1", 20, 30), shared = wallEdge(W, -100, 200, 100, 200);
let poly = sweep(o, new Token(26, 20), [shared]);
poly.level.elevation = { base: 10 };
seeUnder(poly);
ok(near(reach(o, 90, poly.edges), 200 * 16 / 6), "see-under on a level based at 10: the floor there, not 0");
// strips on that level: a 13 ft wall (3 ft above the floor), eye 16: k = 6 / 3 = 2
const low = wallEdge(wall("low", null, 13), -500, 200, 500, 200);
let info = S.sourceInfo(source(16, [low], { id: "L2", elevation: { base: 10 } }, 10));
ok(info.walls.length === 1 && near(info.walls[0].kFar, 2), "strip on a level based at 10: 3 ft wall, 6 ft eye: twice its distance");

const stone = wallEdge(wall("stone", null, 3), -500, 200, 500, 200);

// --- quality levels
settings.quality = "low";
ok(Q.quality().tolerance === 4 && Q.quality().minStrip === 4, "low: 4 px detail");
settings.quality = "medium";
ok(Q.quality().tolerance === 1.5, "medium: 1.5 px");
delete settings.quality;
ok(Q.quality().key === "high" && Q.quality().tolerance === 0, "default: high, exact");
const circle = []; for (let k = 0; k < 720; k++) { const t = k / 720 * 2 * Math.PI; circle.push(Math.cos(t) * 1000, Math.sin(t) * 1000); }
const s4 = Q.simplify(circle, 4);
ok(Q.simplify(circle, 0) === circle && s4.length < circle.length / 4, `simplified at 4 px: ${circle.length / 2} -> ${s4.length / 2} points`);
let worst = 0; for (let i = 0; i < circle.length; i += 2) { let best = Infinity; for (let j = 0; j < s4.length; j += 2) { const k = (j + 2) % s4.length; const ax = s4[j], ay = s4[j + 1], dx = s4[k] - ax, dy = s4[k + 1] - ay, L2 = dx * dx + dy * dy; const t = Math.max(0, Math.min(1, ((circle[i] - ax) * dx + (circle[i + 1] - ay) * dy) / L2)); best = Math.min(best, Math.hypot(ax + dx * t - circle[i], ay + dy * t - circle[i + 1])); } worst = Math.max(worst, best); }
ok(worst <= 4.01, `no point of the shape moves more than 4 px (${worst.toFixed(2)})`);
const thin = S.sourceInfo(source(56, [wallEdge(wall("t", null, 3), -50, 40, 50, 40)]));
ok(S.stripQuads(thin, 0).length === 1 && S.stripQuads(thin, 4).length === 0, "a 2 px strip (40 px away, x1.057): drawn at high, left out at low");
// Same picture at every level, give or take the detail
for (const level of ["high", "medium", "low"]) {
  settings.quality = level;
  const vs = source(6, [stone]);
  const inf = S.sourceInfo(vs);
  const p2 = S.cutPolygon(Q.simplify(circle, Q.quality().tolerance), S.stripQuads(inf, Q.quality().minStrip), o);
  ok(!visible(p2, 0, 300) && visible(p2, 0, 150) && visible(p2, 0, 450), `${level}: the strip behind the 3 ft wall is there`);
}
delete settings.quality;

// --- (4) a token seen over a wall shows above the fog, by its art's alpha
class Gfx { constructor() { this.kids = []; } addChild(c) { this.kids.push(c); c.parent = this; return c; } removeChild(c) { this.kids = this.kids.filter(k => k !== c); c.parent = null; } }
class Sprite {
  constructor(texture) { this.texture = texture; this.anchor = { set: (x, y) => { this.ax = x; this.ay = y; } }; this.transform = { setFromMatrix: m => { this.matrix = m; } }; this.destroyed = false; }
  destroy() { this.parent?.removeChild(this); this.destroyed = true; }
}
globalThis.PIXI.Sprite = Sprite;
let filters = 0;
globalThis.PIXI.Filter = class { constructor(v, f) { filters++; this.fragment = f; } };
const vision = { sight: { preview: new Gfx() }, light: { mask: { preview: new Gfx() } } };
info = S.sourceInfo(source(6, [stone]));
canvas.primary = {};
const mesh = tex => ({ texture: tex, anchor: { x: 0.5, y: 0.5 }, localTransform: { tag: tex }, parent: canvas.primary });
const flier = Object.assign(new Token(21, 15), { center: { x: 0, y: 300 }, mesh: mesh("flier.webp"), isVisible: true });
const lurker = Object.assign(new Token(1, 0), { center: { x: 50, y: 300 }, mesh: mesh("lurker.webp"), isVisible: false });
const outside = Object.assign(new Token(6, 0), { center: { x: 0, y: -300 }, mesh: mesh("outside.webp"), isVisible: true });
canvas.tokens = { placeables: [flier, lurker, outside] };
ok(S.revealSeenTokens(vision, [info]) === 1, "only the token in a strip that Foundry says is seen");
const [sp] = vision.sight.preview.kids;
ok(sp && sp.texture === "flier.webp" && sp.matrix?.tag === "flier.webp" && sp.ax === 0.5, "a sprite of its own art, placed exactly like its mesh");
ok(sp.filters?.[0]?.fragment.includes("vec4(a, 0.0, 0.0, a)") && filters === 1, "the art's alpha written as the mask's red (one shared filter)");
ok(vision.light.mask.preview.kids.length === 1, "on both preview graphics (shown, never explored)");
S.clearSilhouettes();
ok(vision.sight.preview.kids.length === 0 && sp.destroyed, "cleared (removed and destroyed) before the next refresh");
const noArt = Object.assign(new Token(21, 15), { center: { x: 0, y: 300 }, isVisible: true });
canvas.tokens = { placeables: [noArt] };
ok(S.revealSeenTokens(vision, [info]) === 0 && vision.sight.preview.kids.length === 0, "no art to show: nothing revealed (no square, no oval)");
ok(S.tokenHidden({ ...source(6, [stone]) }, flier, { x: 0, y: 300 }) === false, "the 15 ft flier over the 3 ft wall: seen (its top 21 is above the line)");
canvas.tokens = { placeables: [] };

// --- 0.3.2: something floating behind a raised partition, seen from below it
{
  // Eye 6 on the ground, partition 10..20 at 500 px; a token at 13 ft (top 19) just past it.
  const part = wallEdge(wall("part", 10, 20), -500, 500, 500, 500);
  const vs = source(6, [part]);
  const at = (elev, top, y = 540) => S.tokenHidden(vs, new Token(top, elev), { x: 0, y });
  ok(at(13, 19) === true, "13 ft flier (13..19) just behind the 10-20 ft partition, eye 6: wholly behind it: hidden");
  ok(at(0, 6) === false, "a 6 ft token on the ground there: seen under the partition");
  ok(at(25, 31) === false, "one at 25 ft: seen over it");
  ok(at(13, 19, 1500) === false, "the 13 ft flier 1500 px back: the line under the partition is at 18 ft there, above its feet: seen under it");
  ok(g.hiddenBehind(o, 6, { a: { x: -500, y: 500 }, b: { x: 500, y: 500 }, bottom: 10, top: 20 }, { x: 0, y: 540 }, 13, 19), "the rule itself (raised wall, eye below)");
  ok(g.hiddenBehind(o, 56, { a: { x: -500, y: 295 }, b: { x: 500, y: 295 }, bottom: 10, top: 20 }, { x: 0, y: 400 }, 0, 6), "and still the same for an eye above (0.2's case)");
}

// --- (6) sector culling gives the same picture
{
  const walls = [stone, wallEdge(wall("far", null, 3), -500, 1500, 500, 1500), wallEdge(wall("side", null, 3), -1500, -500, -1500, 500)];
  const inf = S.sourceInfo(source(6, walls));
  const qs = S.stripQuads(inf);
  // a shape that stops short of the far wall (a tall wall at y 800 in the way)
  const shape = [-2000, -2000, 2000, -2000, 2000, 800, -2000, 800];
  const culled = S.cutPolygon(shape, qs, o);
  const plain = S.cutPolygon(shape, qs.map(q => [...q]), o);   // without .near: nothing skipped
  let diff = 0;
  for (let x = -1990; x < 2000; x += 53) for (let y = -1990; y < 800; y += 47) if (visible(culled, x, y) !== visible(plain, x, y)) diff++;
  ok(diff === 0 && qs.every(q => Number.isFinite(q.near)), `culling strips beyond what a slice reaches changes nothing (${diff} differences)`);
}

// --- one-way walls (0.3.3): no strip from the side the wall lets sight through
{
  const oneWay = dir => wallEdge(wall(`ow${dir}`, null, 3), -500, 200, 500, 200, { direction: dir });
  const n = dir => S.sourceInfo(source(6, [oneWay(dir)])).walls.length;
  const eyeSide = oneWay(1).orientPoint(o);
  ok(n(0) === 1, "a two-way low wall: a strip");
  ok(n(eyeSide) === 0 && n(3 - eyeSide) === 1, "a one-way low wall: a strip from the side it blocks, none from the other (core's rule)");
}

// --- 0.4: Slow Doors' door pieces throw strips like walls
{
  // An open Swing leaf, 8 ft, from (-50, 200) to (50, 200), no wall behind it (object null).
  const leaf = (extra = {}, bounds = { bottom: null, top: 8, frame: 3 }) =>
    Object.assign(wallEdge(null, -50, 200, 50, 200, { id: "slow-doors-W1-leaf0", ...extra }), { slowDoorsPieceBounds: bounds });
  const strips = (edge, eye = 10) => S.sourceInfo(source(eye, [edge])).walls;
  let w = strips(leaf());
  ok(w.length === 1 && w[0].piece && w[0].top === 8 && w[0].bottom === -Infinity && near(w[0].kFar, 5), "8 ft leaf, eye 10: a strip like an 8 ft wall (out to 10/2 = 5 x)");
  ok(strips(leaf(), 6).length === 0, "eye below its top: no strip (Slow Doors blocks it)");
  ok(strips(Object.assign(leaf(), { slowDoorsReveal: {} })).length === 0, "reveal funnels: left alone");
  ok(strips(Object.assign(leaf(), { slowDoorsLight: true })).length === 0, "light-only copies: left alone");
  ok(strips(leaf({ sight: 0 })).length === 0, "a piece that doesn't block sight: no strip");
  w = strips(leaf({}, { bottom: 3, top: 8, frame: 1 }));
  ok(w.length === 1 && near(w[0].kNear, 10 / 7), "raised Door Bottom 3 ft: the floor shows under it first (kNear 10/7), then the strip");
  const noBand = Object.assign(wallEdge(null, -50, 200, 50, 200, { id: "slow-doors-W1-x" }), { heightBounds: { bottom: 0, top: 8 } });
  ok(strips(noBand).length === 0, "a Slow Doors edge with no piece bounds: left alone");
  // Pieces move every frame: "slowDoors.edgesChanged" makes cached strips stale.
  const edges = [leaf()];
  const vs = source(10, []); vs.los.level.edges = { getEdges: () => new Set(edges) };
  const before = S.sourceInfo(vs);
  edges[0] = Object.assign(wallEdge(null, -50, 300, 50, 300, { id: "slow-doors-W1-leaf0" }), { slowDoorsPieceBounds: { bottom: null, top: 8 } });
  ok(S.sourceInfo(vs) === before, "same line of sight, no door news: cached");
  S.doorsMoved();
  const after = S.sourceInfo(vs);
  ok(after !== before && after.walls[0].a.y === 300, "after slowDoors.edgesChanged: worked out again with the leaf where it is now");
  // and a piece hides a short token behind it, like a wall
  ok(S.tokenHidden(source(10, [leaf()]), new Token(2, 0), { x: 0, y: 260 }) === true, "a 2 ft token just behind the 8 ft leaf, eye 10: hidden");
}

// --- 0.4.1: Slow Doors' lintels (the wall above an open doorway) keep the wall's strip
{
  // A 20 ft wall with a doorway 0..8 ft, 200 px ahead; eye 30.
  const lintel = (n, bounds) => Object.assign(wallEdge(null, -50, 200, 50, 200, { id: `slow-doors-W1-lintel${n}` }), { slowDoorsPieceBounds: { lintel: true, ...bounds } });
  const above = lintel(0, { bottom: 8, top: 20, floor: 0 });
  let w = S.sourceInfo(source(30, [above])).walls;
  ok(w.length === 1 && w[0].lintel && near(w[0].kNear, 30 / 22) && near(w[0].kFar, 3), "open door, eye 30: floor seen through the doorway to 30/22 x, the lintel's strip from there to 3 x");
  const closed = wallEdge(wall("W1", null, 20), -50, 200, 50, 200);
  ok(near(S.sourceInfo(source(30, [closed])).walls[0].kFar, 3), "door closed (the real wall): the same far edge, 3 x: the strip doesn't pop");
  ok(S.sourceInfo(source(15, [above])).walls.length === 0, "eye 15 inside the lintel's band: no strip (Slow Doors includes the lintel in the sweep)");
  const info6 = S.sourceInfo(source(6, [above]));
  ok(info6.walls.length === 0 && info6.overhead.length === 1, "eye 6 under the lintel: no floor strip; in the token test as a raised wall");
  ok(S.tokenHidden(source(6, [above]), new Token(15, 9), { x: 0, y: 230 }) === true, "a token floating at 9-15 ft just through the doorway, eye 6: wholly behind the lintel: hidden");
  // A raised doorway 4..8 ft: the lintel below it too
  const below = lintel(1, { bottom: null, top: 4 });
  w = S.sourceInfo(source(30, [above, lintel(0, { bottom: 8, top: 20 }), below].slice(1))).walls;
  ok(w.length === 2 && w.some(x => x.top === 4 && x.kNear === 1 && near(x.kFar, 30 / 26)), "raised doorway: the lintel below hides the floor up to 30/26 x, the doorway shows to 30/22 x, then the upper strip");
  ok(S.sourceInfo(source(30, [Object.assign(lintel(2, { bottom: 8, top: 20 }), { sight: 0 })])).walls.length === 0, "a lintel with no sight: no strip");
}

// --- 0.4.2: one eye per line of sight (the door pop)
{
  // Closed: a raised wall 8..108 with the eye inside its band is see-under's
  // (the sweep's eye). Open: the lower lintel 8..11.5 is a strip. Both must
  // use the eye that line of sight was swept with.
  const Wd = wall("door", 8, 108), real = wallEdge(Wd, -50, 200, 50, 200);
  const sw = sweep(o, new Token(20, 15), [real]);
  seeUnder(sw);
  ok(sw.wpEye === 20 && near(reach(o, 90, sw.edges), 200 * 20 / 12), "closed: see-under pushes the wall to 20/12 x and records the sweep's eye on the polygon");
  const low = Object.assign(wallEdge(null, -50, 200, 50, 200, { id: "slow-doors-door-lintel1" }), { slowDoorsPieceBounds: { bottom: 8, top: 11.5, lintel: true } });
  const vs = source(21, [low]);       // the token's live eye says 21 for a moment...
  vs.los.wpEye = 20;                 // ...but this line of sight was swept with 20
  const w = S.sourceInfo(vs).walls[0];
  ok(w && near(w.kNear, 20 / 12), "open: the lower lintel's strip starts at 20/12 x, exactly where the closed wall's push ended (the sweep's eye, not the live one)");
  const vs2 = source(21, [low]);
  ok(near(S.sourceInfo(vs2).walls[0].kNear, 21 / 13), "no eye recorded on the sweep: the token's live eye");
}


// --- benchmark helper: fresh every time, at any quality
{
  const vs = source(6, [stone]);
  const a = S.measureStrips(vs, "high"), b = S.measureStrips(vs, "low");
  ok(a && a.strips === 1 && a.walls === 1 && a.pieces > 0 && Number.isFinite(a.ms) && b.strips === 1, "measureStrips: one strip from one low wall, cut, at high and low");
}

// --- (5) the outline view
const drawn = [];
globalThis.PIXI.Graphics = class { constructor() { this.destroyed = false; } clear() { drawn.length = 0; return this; } lineStyle() { return this; } drawPolygon(p) { drawn.push(["poly", p.length]); return this; } moveTo() { drawn.push(["move"]); return this; } lineTo() { return this; } };
canvas.interface = { addChild(c) { c.parent = this; } };
canvas.stage = { scale: { x: 1 } };
const ctl = source(6, [stone]); ctl.object.controlled = true;
ctl.los.edges = new Set([Object.assign(wallEdge(W, -100, 600, 100, 600), { wpPushed: 3 })]);
canvas.effects = { visionSources: new Map([["c", ctl]]) };
const O = await import("../overlay.js");
settings.outlines = "controlled"; O.drawOverlay();
ok(drawn.filter(d => d[0] === "poly").length === 1 && drawn.some(d => d[0] === "move"), "on: the controlled token's strip and its pushed wall outlined");
settings.outlines = "off"; O.drawOverlay();
ok(drawn.length === 0, "off: cleared");
done();
