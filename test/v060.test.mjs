// 0.6.0: leaning over low walls.
import { createRequire } from "node:module";
import { Token, wall, wallEdge, ok, near, done, settings } from "./stubs.mjs";
globalThis.ClipperLib = createRequire(import.meta.url)("clipper-lib");
const S = await import("../shadow-strips.js");
const G = await import("../geometry.js");
const L = await import("../lean.js");

// geometry
const p = G.leanPoint({ x: 0, y: 0 }, { x: -500, y: 60 }, { x: 500, y: 60 }, 40);
ok(near(p.x, 0) && near(p.y, 40), "leans straight toward the wall's nearest point");
const q = G.leanPoint({ x: 0, y: 0 }, { x: -500, y: 20 }, { x: 500, y: 20 }, 40);
ok(near(q.y, 19), "never onto the wall: stops 1 px short");
ok(G.leanPoint({ x: 0, y: 0 }, { x: 0, y: 60 }, { x: 0, y: 60 }, 0).y === 0, "no reach: the centre");

// a 5 ft token (100 px, 20 px a foot), eye 6 ft, a 3 ft wall 60 px ahead
canvas.dimensions = { size: 100, distance: 5 };
const token = Object.assign(new Token(6, 0), { id: "t", w: 100, h: 100 });
ok(near(L.leanReach(token), 40), "reach: half the token (50 px) less 0.5 ft (10 px)");
settings.leanInset = 0; ok(near(L.leanReach(token), 50), "inset 0: to the edge");
settings.leanInset = -1; ok(near(L.leanReach(token), 70), "negative: past the edge");
delete settings.leanInset;
settings.lean = false; ok(L.leanReach(token) === 0, "off: no lean");
delete settings.lean;

settings.leanRange = 0;   // exact geometry here; the fade has its own tests (v061)
const low = wallEdge(wall("low", null, 3), -500, 60, 500, 60);
function source() {
  const los = { origin: { x: 0, y: 0 }, getBounds: () => ({ x: -2000, y: -2000, width: 4000, height: 4000 }), level: { id: `L${Math.random()}`, elevation: { base: 0 } }, edges: new Set(), config: {} };
  los.level.edges = { getEdges: () => new Set([low]) };
  return { object: token, los, shape: { points: [] }, light: { points: [] }, hasActiveLayer: true };
}
let src = source();
let quad = S.stripQuads(S.sourceInfo(src))[0];
const ys = [quad[1], quad[3], quad[5], quad[7]];
ok(near(Math.min(...ys), 60) && near(Math.max(...ys), 80), "leaning: the strip runs 60..80 px (not 60..120)");
ok(near(quad.near, 60), "strip start measured from the centre");
const target = new Token(1, 0);
ok(S.tokenHidden(src, target, { x: 0, y: 100 }) === false, "a 1 ft token 2 ft past the wall: seen over it while leaning");
ok(S.tokenHidden(src, target, { x: 0, y: 70 }) === true, "...but still hidden right behind it");

settings.lean = false;
src = source();
quad = S.stripQuads(S.sourceInfo(src))[0];
ok(near(Math.max(quad[1], quad[3], quad[5], quad[7]), 120), "lean off: from the centre, 60..120 px as before");
ok(S.tokenHidden(src, target, { x: 0, y: 100 }) === true, "lean off: that token hidden");
delete settings.lean;

// raised walls (seeing under) still from the centre: no lean there
const { seeUnder } = await import("../see-under.js");
ok(typeof seeUnder === "function", "see-under untouched (it has no lean)");
done();
