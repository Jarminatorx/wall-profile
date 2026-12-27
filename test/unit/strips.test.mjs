// (2) Shadow strips behind walls lower than the eye: geometry, the cut drawn
// into the vision mask, and tokens hidden in a strip.
import { describe, it, expect, beforeAll } from "vitest";
import { createRequire } from "node:module";
import { Token, AmbientLight, settings, wall, wallEdge, ownedEdge } from "./stubs.mjs";
globalThis.ClipperLib = createRequire(import.meta.url)("clipper-lib");
const g = await import("../../scripts/core/geometry.js");
const S = await import("../../scripts/vision/shadow-strips.js");
const { K } = await import("./cutting.mjs");

describe("the band behind a wall", () => {
  it("eye 6 over a 3 ft wall on the floor: hidden from the wall to 2 x its distance", () => {
    const band = g.shadowBand(6, 0, -Infinity, 3);
    expect(band).toBeTruthy();
    expect(band.kNear).toBe(1);
    expect(band.kFar).toBeNear(2);
  });
  it("eye 56 over a 3 ft wall: a thin strip, 1.057 x", () => {
    const band = g.shadowBand(56, 0, -Infinity, 3);
    expect(band.kFar).toBeNear(56 / 53);
  });
  const band = g.shadowBand(56, 0, 10, 20);
  it("eye 56 over a partition 10-20: floor seen under it to 1.22 x, hidden from there to 1.56 x", () => {
    expect(band.kNear).toBeNear(56 / 46);
    expect(band.kFar).toBeNear(56 / 36);
  });
  it("a 50 ft token with the partition 295 px away: hidden band 359..459 px", () => {
    expect(295 * band.kNear).toBeNear(359.1, 1e-3);
    expect(295 * band.kFar).toBeNear(458.9, 1e-3);
  });
  it("eye inside the band: no strip (the wall blocks; see-under's case)", () => {
    expect(g.shadowBand(16, 0, 10, 20)).toBeNull();
  });
  it("eye at or below the top: no strip (the wall blocks)", () => {
    expect(g.shadowBand(3, 0, -Infinity, 3)).toBeNull();
    expect(g.shadowBand(2, 0, -Infinity, 3)).toBeNull();
  });
  it("a wall no taller than the floor: no strip", () => {
    expect(g.shadowBand(10, 5, -Infinity, 4)).toBeNull();
  });
});

describe("token hiding: the 3D test (eye 6, a 3 ft wall 200 px ahead)", () => {
  const o = { x: 0, y: 0 };
  const low = { a: { x: -500, y: 200 }, b: { x: 500, y: 200 }, bottom: -Infinity, top: 3 };
  // 300 px out the line over the wall is at 6 - 3 / (2/3) = 1.5 ft
  it("a 1 ft token 300 px out: under the line of sight (1.5 ft there): hidden", () => {
    expect(g.hiddenBehind(o, 6, low, { x: 0, y: 300 }, 0, 1)).toBe(true);
  });
  it("a 6 ft token there: its top rises above the line: seen", () => {
    expect(g.hiddenBehind(o, 6, low, { x: 0, y: 300 }, 0, 6)).toBe(false);
  });
  it("past the strip (2 x 200 = 400): seen", () => {
    expect(g.hiddenBehind(o, 6, low, { x: 0, y: 450 }, 0, 1)).toBe(false);
  });
  it("on the viewer's side of the wall: seen", () => {
    expect(g.hiddenBehind(o, 6, low, { x: 0, y: 150 }, 0, 1)).toBe(false);
  });
  it("off past the wall's end: seen", () => {
    expect(g.hiddenBehind(o, 6, low, { x: 900, y: 300 }, 0, 1)).toBe(false);
  });
  // A partition 10-20, eye 56, 295 px ahead
  const part = { a: { x: -500, y: 295 }, b: { x: 500, y: 295 }, bottom: 10, top: 20 };
  it("partition: a 6 ft token at 400 (in 359..459): hidden", () => {
    expect(g.hiddenBehind(o, 56, part, { x: 0, y: 400 }, 0, 6)).toBe(true);
  });
  it("an 8 ft one there: its top above the line over (7.2 ft): seen", () => {
    expect(g.hiddenBehind(o, 56, part, { x: 0, y: 400 }, 0, 8)).toBe(false);
  });
  it("at 340 (before 359): its feet below the line under the partition: seen under it", () => {
    expect(g.hiddenBehind(o, 56, part, { x: 0, y: 340 }, 0, 6)).toBe(false);
  });
});

const o = { x: 0, y: 0 };
const box = { x: -2000, y: -2000, width: 4000, height: 4000 };
const square = [-2000, -2000, 2000, -2000, 2000, 2000, -2000, 2000];
const stone = wallEdge(wall("stone", null, 3), -500, 200, 500, 200);
const tall = wallEdge(wall("tall", null, 20), -500, -300, 500, -300);
const partition = wallEdge(wall("part", 10, 20), -500, 600, 500, 600);
const sd = ownedEdge(wallEdge(wall("sd", null, 3), -500, 250, 500, 250, { id: "slow-doors-x-reveal0" }), { role: "other" });
const all = [stone, tall, partition, sd];
function source(eye, edges = all) {
  const token = new Token(eye);
  const los = { origin: { ...o }, config: {}, getBounds: () => box, level: { edges: { getEdges: () => new Set(edges) } } };
  return { object: token, los, shape: { points: [...square] }, light: { points: [...square] }, hasActiveLayer: true };
}

describe("a vision source with walls around it", () => {
  let src, info;
  it("eye 6: a strip only behind the 3 ft wall (the 20 ft wall blocks, the eye is under the partition, Slow Doors' edge left alone)", () => {
    src = source(6);
    info = S.sourceInfo(src);
    expect(info.walls.map(w => w.id).join()).toBe("stone");
  });
  it("eye 56: strips behind every wall it looks over", () => {
    src = source(56);
    info = S.sourceInfo(src);
    expect(info.walls.map(w => w.id).sort().join()).toBe("part,stone,tall");
  });
  it("cached on the source's line-of-sight polygon", () => {
    expect(S.sourceInfo(src)).toBe(info);
  });
  it("module off: no strips", () => {
    settings.enabled = false;
    try {
      expect(S.sourceInfo(source(56))).toBeNull();
    } finally {
      settings.enabled = true;
    }
  });
  it("Advanced Vision off: no strips", () => {
    canvas.scene.flags["wall-profile"] = { advancedVision: false };
    try {
      expect(S.sourceInfo(source(56))).toBeNull();
    } finally {
      canvas.scene.flags["wall-profile"] = {};
    }
  });
  it("only tokens' vision", () => {
    expect(S.sourceInfo({ ...source(56), object: new AmbientLight(56) })).toBeNull();
  });
});

const area = flat => { let s = 0; for (let i = 0; i < flat.length; i += 2) { const j = (i + 2) % flat.length; s += flat[i] * flat[j + 1] - flat[j] * flat[i + 1]; } return Math.abs(s) / 2; };
const inside = (flat, x, y) => { let c = false; for (let i = 0, j = flat.length - 2; i < flat.length; j = i, i += 2) { const xi = flat[i], yi = flat[i + 1], xj = flat[j], yj = flat[j + 1]; if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c; } return c; };
const visible = (pieces, x, y) => pieces.some(p => inside(p.outer, x, y) && !p.holes.some(h => inside(h, x, y)));

describe("the cut", () => {
  let pieces6, quad;
  beforeAll(() => {
    pieces6 = K.cutPolygon(square, K.stripQuads(S.sourceInfo(source(6))), o);
    quad = K.stripQuads(S.sourceInfo(source(6)))[0];
  });
  it("eye 6: the floor 200..400 px behind the 3 ft wall is cut out", () => {
    expect(pieces6).toBeTruthy();
    expect(visible(pieces6, 0, 300)).toBe(false);
    expect(visible(pieces6, 200, 350)).toBe(false);
  });
  it("in front of it, past the strip, behind the viewer: still drawn", () => {
    expect(visible(pieces6, 0, 150)).toBe(true);
    expect(visible(pieces6, 0, 450)).toBe(true);
    expect(visible(pieces6, 0, -1000)).toBe(true);
  });
  it("cut into sectors around the eye: drawn exactly where the shape is and the strip isn't", () => {
    // Sampled on a grid.
    let wrong = 0;
    for (let x = -1990; x < 2000; x += 37) for (let y = -1990; y < 2000; y += 41) if (visible(pieces6, x, y) === inside(quad, x, y)) wrong++;
    expect(wrong).toBe(0);
  });
  it("in one piece (no eye given): exactly shape minus strip", () => {
    const whole = K.cutPolygon(square, [quad]);
    expect(whole.reduce((s, p) => s + area(p.outer) - p.holes.reduce((t, h) => t + area(h), 0), 0)).toBeNear(4000 * 4000 - area(quad), 1e-6);
  });
  it("eye 56: a thin strip behind the 3 ft wall (200..211)", () => {
    const pieces56 = K.cutPolygon(square, K.stripQuads(S.sourceInfo(source(56))), o);
    expect(visible(pieces56, 0, 205)).toBe(false);
    expect(visible(pieces56, 0, 215)).toBe(true);
  });
  it("eye 56: floor seen under the partition (600..730), hidden 730..933, seen again past it", () => {
    const pieces56 = K.cutPolygon(square, K.stripQuads(S.sourceInfo(source(56))), o);
    expect(visible(pieces56, 0, 700)).toBe(true);
    expect(visible(pieces56, 0, 800)).toBe(false);
    expect(visible(pieces56, 0, 940)).toBe(true);
  });
  it("a strip seen from a lean point is cut to its ends, past the bearings of its wall", () => {
    const leant = { o, reach: 1500, walls: [{ a: { x: -100, y: 60 }, b: { x: 100, y: 60 }, vantage: { x: 0, y: 37.57 }, ...g.shadowBand(4.45, 0, -Infinity, 4) }] };
    const strip = K.stripQuads(leant), drawn = K.cutPolygon(square, strip, o);
    let wrong = 0;
    for (let x = -1490; x < 1500; x += 37) for (let y = -990; y < 1000; y += 41) if (visible(drawn, x, y) === inside(strip[0], x, y)) wrong++;
    expect(wrong).toBe(0);
  });
  it("nothing cut: null (drawn as is)", () => {
    expect(K.cutPolygon(square, [])).toBeNull();
    expect(K.cutPolygon(square, [[5000, 5000, 5100, 5000, 5100, 5100, 5000, 5100]])).toBeNull();
  });
  it("no Clipper: drawn as is", () => {
    expect(K.cutPolygon(square, K.stripQuads(S.sourceInfo(source(56))), o, null)).toBeNull();
  });
});

// A strip's corners run one way round or the other depending on which end of
// its wall is "a"; where two strips with opposite turns overlapped, Clipper's
// non-zero rule cancelled them and the overlap showed as seen.
describe("overlapping strips (0.2.1): the house corner and the partition meeting the side wall", () => {
  const eye = { x: 490, y: 722 };
  const westQ = g.stripQuad(eye, { x: 1083, y: 387 }, { x: 1083, y: 903 }, 1, 56 / 36);
  const northQ = g.stripQuad(eye, { x: 1083, y: 387 }, { x: 1600, y: 387 }, 1, 56 / 36);
  const northRev = g.stripQuad(eye, { x: 1600, y: 387 }, { x: 1083, y: 387 }, 1, 56 / 36);
  const big = [0, 0, 3000, 0, 3000, 2000, 0, 2000];
  for (const [name, quads] of [["same turn", [westQ, northQ]], ["opposite turns", [westQ, northRev]]]) {
    for (const origin of [eye, null]) {
      const pieces = K.cutPolygon(big, quads, origin);
      it(`${name}${origin ? "" : ", one piece"}: just outside the house's north-west corner, behind the west wall and the north wall: hidden`, () => {
        expect(visible(pieces, 1300, 300)).toBe(false);
      });
      it(`${name}${origin ? "" : ", one piece"}: each strip hidden on its own; the house's far side seen`, () => {
        expect(visible(pieces, 1200, 600)).toBe(false);
        expect(visible(pieces, 1500, 300)).toBe(false);
        expect(visible(pieces, 1500, 600)).toBe(true);
      });
    }
  }
});

class Gfx {
  constructor(name) { this.name = name; this.log = []; }
  drawShape(s) { this.log.push(["shape", s]); return this; }
  drawPolygon(p) { this.log.push(["poly", p.length]); return this; }
  beginHole() { this.log.push(["hole"]); return this; }
  endHole() { this.log.push(["endHole"]); return this; }
}
const viewer = source(6), other = source(6, []);

describe("drawing into the vision mask", () => {
  const vision = { sight: new Gfx("sight"), light: { mask: new Gfx("mask") } };
  const core = function () {   // what V14's refreshVisibility does per vision source
    for (const s of canvas.effects.visionSources.values()) { this.vision.sight.drawShape(s.shape); this.vision.light.mask.drawShape(s.light); }
    return "drawn";
  };
  const visibility = { vision };
  let result;
  beforeAll(() => {
    canvas.effects = { visionSources: new Map([["a", viewer], ["b", other]]) };
    result = S.refreshVisibilityWrapper.call(visibility, core.bind(visibility));
  });
  it("WRAPPER: calls through and returns its result", () => {
    expect(result).toBe("drawn");
  });
  it("the viewer's shape is drawn as pieces (shape minus strips); the other viewer's shape as is", () => {
    const sightLog = vision.sight.log.map(e => e[0]).join(" ");
    expect(sightLog).toMatch(/^poly( poly| hole| endHole)* shape$/);
  });
  it("the viewer without strips: its own shape, whole (so it still shows floor the first one can't see)", () => {
    expect(vision.sight.log.at(-1)[1]).toBe(other.shape);
  });
  it("the light perception mask is cut the same way", () => {
    expect(vision.light.mask.log.filter(e => e[0] === "poly")).toHaveLength(vision.sight.log.filter(e => e[0] === "poly").length);
  });
  it("a strip inside a slice: drawn as a hole", () => {
    // A strip wholly inside one sector's slice comes out as a hole in it.
    const holeQuad = [[-310, 1450, -210, 1450, -210, 1520, -310, 1520]];   // bearings 98-102 deg, inside the 90-112.5 sector
    const holed = K.cutPolygon(square, holeQuad, o);
    expect(holed.some(p => p.holes.length === 1)).toBe(true);
    expect(visible(holed, -260, 1485)).toBe(false);
    expect(visible(holed, -260, 1400)).toBe(true);
  });
  it("drawShape restored afterwards", () => {
    expect(Object.hasOwn(vision.sight, "drawShape")).toBe(false);
    expect(Object.hasOwn(vision.light.mask, "drawShape")).toBe(false);
  });
  it("no beginHole: the shape drawn as it was (the plain height band)", () => {
    const plain = { sight: { log: [], drawShape(s) { this.log.push(s); return this; }, drawPolygon() { throw new Error("no"); } }, light: { mask: new Gfx("m2") } };
    S.refreshVisibilityWrapper.call({ vision: plain }, core.bind({ vision: plain }));
    expect(plain.sight.log[0]).toBe(viewer.shape);
  });
  it("module off: shapes drawn as they are", () => {
    settings.enabled = false;
    try {
      const v2 = { sight: new Gfx("s"), light: { mask: new Gfx("m") } };
      S.refreshVisibilityWrapper.call({ vision: v2 }, core.bind({ vision: v2 }));
      expect(v2.sight.log.every(e => e[0] === "shape")).toBe(true);
    } finally {
      settings.enabled = true;
    }
  });
});

describe("tokens in a strip", () => {
  const pt = (x, y) => ({ point: { x, y } });
  const shorty = new Token(1, 0), person = new Token(6, 0);
  const dm = { walls: true };
  it("eye 6: a 1 ft token in the strip is hidden, a 6 ft one isn't", () => {
    expect(S.tokenHidden(viewer, shorty, { x: 0, y: 300 })).toBe(true);
    expect(S.tokenHidden(viewer, person, { x: 0, y: 300 })).toBe(false);
  });
  it("_testLOS WRAPPER: in sight per Foundry, hidden in the strip: not seen", () => {
    expect(S.testLOSWrapper.call(dm, () => true, viewer, {}, shorty, pt(0, 300))).toBe(false);
  });
  it("a tall enough token: seen", () => {
    expect(S.testLOSWrapper.call(dm, () => true, viewer, {}, person, pt(0, 300))).toBe(true);
  });
  it("not in Foundry's sight: stays unseen", () => {
    expect(S.testLOSWrapper.call(dm, () => false, viewer, {}, person, pt(0, 300))).toBe(false);
  });
  it("a detection mode that ignores walls: untouched", () => {
    expect(S.testLOSWrapper.call({ walls: false }, () => true, viewer, {}, shorty, pt(0, 300))).toBe(true);
  });
  it("not a token (a note, a light): untouched", () => {
    expect(S.testLOSWrapper.call(dm, () => true, viewer, {}, { document: { elevation: 0 } }, pt(0, 300))).toBe(true);
  });
  it("always calls through", () => {
    let calls = 0;
    S.testLOSWrapper.call(dm, () => { calls++; return true; }, viewer, {}, shorty, pt(0, 300));
    expect(calls).toBe(1);
  });
});
