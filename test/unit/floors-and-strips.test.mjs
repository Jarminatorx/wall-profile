// 0.3: floors at the level's base, roofs over Regions, tokens seen over a
// wall drawn above the fog, sector culling, the outline view.
import { describe, it, expect, beforeAll } from "vitest";
import { createRequire } from "node:module";
import { Token, settings, wall, wallEdge, sweep, reach, near } from "./stubs.mjs";
globalThis.ClipperLib = createRequire(import.meta.url)("clipper-lib");
const { floorAt, levelOfSource } = await import("../../height-model/floor.js");
const { sweptEye, recordEye, recordPushed } = await import("../../height-model/sweeps.js");
const g = await import("../../core/geometry.js");
const { seeUnder } = await import("../../see-under.js");
const S = await import("../../shadow-strips.js");
const R = await import("../../height-model/registry.js");
const { K } = await import("./cutting.mjs");
const Q = await import("../../quality.js");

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

const W = wall("w1", 20, 30);
const stone = wallEdge(wall("stone", null, 3), -500, 200, 500, 200);

describe("floors at the level's base", () => {
  it("floor: the level's base", () => {
    expect(floorAt({ elevation: { base: 10 } })).toBe(10);
  });
  it("no level: 0", () => {
    expect(floorAt()).toBe(0);
    expect(floorAt({ elevation: {} })).toBe(0);
  });
  it("from a vision source's line of sight", () => {
    expect(floorAt(levelOfSource({ los: { level: { elevation: { base: 30 } } } }))).toBe(30);
  });
  it("see-under on a level based at 10: the floor there, not 0", () => {
    // floor 10, partition 20..30, eye 26: k = 16 / 6
    const shared = wallEdge(W, -100, 200, 100, 200);
    const poly = sweep(o, new Token(26, 20), [shared]);
    poly.level.elevation = { base: 10 };
    seeUnder(poly);
    expect(reach(o, 90, poly.edges)).toBeNear(200 * 16 / 6);
  });
  it("strip on a level based at 10: 3 ft wall, 6 ft eye: twice its distance", () => {
    // a 13 ft wall (3 ft above the floor), eye 16: k = 6 / 3 = 2
    const low = wallEdge(wall("low", null, 13), -500, 200, 500, 200);
    const info = S.sourceInfo(source(16, [low], { id: "L2", elevation: { base: 10 } }, 10));
    expect(info.walls).toHaveLength(1);
    expect(info.walls[0].kFar).toBeNear(2);
  });
});

const circle = []; for (let k = 0; k < 720; k++) { const t = k / 720 * 2 * Math.PI; circle.push(Math.cos(t) * 1000, Math.sin(t) * 1000); }
const s4 = Q.simplify(circle, 4);
let worst = 0; for (let i = 0; i < circle.length; i += 2) { let best = Infinity; for (let j = 0; j < s4.length; j += 2) { const k = (j + 2) % s4.length; const ax = s4[j], ay = s4[j + 1], dx = s4[k] - ax, dy = s4[k + 1] - ay, L2 = dx * dx + dy * dy; const t = Math.max(0, Math.min(1, ((circle[i] - ax) * dx + (circle[i + 1] - ay) * dy) / L2)); best = Math.min(best, Math.hypot(ax + dx * t - circle[i], ay + dy * t - circle[i + 1])); } worst = Math.max(worst, best); }

describe("quality levels", () => {
  it("low: 4 px detail", () => {
    settings.quality = "low";
    expect(Q.quality().tolerance).toBe(4);
    expect(Q.quality().minStrip).toBe(4);
  });
  it("medium: 1.5 px", () => {
    settings.quality = "medium";
    expect(Q.quality().tolerance).toBe(1.5);
  });
  it("default: high, exact", () => {
    delete settings.quality;
    expect(Q.quality().key).toBe("high");
    expect(Q.quality().tolerance).toBe(0);
  });
  it(`simplified at 4 px: ${circle.length / 2} -> ${s4.length / 2} points`, () => {
    expect(Q.simplify(circle, 0)).toBe(circle);
    expect(s4.length).toBeLessThan(circle.length / 4);
  });
  it(`no point of the shape moves more than 4 px (${worst.toFixed(2)})`, () => {
    expect(worst).toBeLessThanOrEqual(4.01);
  });
  it("a 2 px strip (40 px away, x1.057): drawn at high, left out at low", () => {
    const thin = S.sourceInfo(source(56, [wallEdge(wall("t", null, 3), -50, 40, 50, 40)]));
    expect(K.stripQuads(thin, 0)).toHaveLength(1);
    expect(K.stripQuads(thin, 4)).toHaveLength(0);
  });
  // Same picture at every level, give or take the detail
  for (const level of ["high", "medium", "low"]) {
    it(`${level}: the strip behind the 3 ft wall is there`, () => {
      settings.quality = level;
      try {
        const vs = source(6, [stone]);
        const inf = S.sourceInfo(vs);
        const p2 = K.cutPolygon(Q.simplify(circle, Q.quality().tolerance), K.stripQuads(inf, Q.quality().minStrip), o);
        expect(visible(p2, 0, 300)).toBe(false);
        expect(visible(p2, 0, 150)).toBe(true);
        expect(visible(p2, 0, 450)).toBe(true);
      } finally {
        delete settings.quality;
      }
    });
  }
});

class Gfx { constructor() { this.kids = []; } addChild(c) { this.kids.push(c); c.parent = this; return c; } removeChild(c) { this.kids = this.kids.filter(k => k !== c); c.parent = null; } }
class Sprite {
  constructor(texture) { this.texture = texture; this.anchor = { set: (x, y) => { this.ax = x; this.ay = y; } }; this.transform = { setFromMatrix: m => { this.matrix = m; } }; this.destroyed = false; }
  destroy() { this.parent?.removeChild(this); this.destroyed = true; }
}

describe("a token seen over a wall shows above the fog, by its art's alpha", () => {
  let filters = 0, vision, info, flier, sp;
  beforeAll(() => {
    globalThis.PIXI.Sprite = Sprite;
    globalThis.PIXI.Filter = class { constructor(v, f) { filters++; this.fragment = f; } };
    vision = { sight: { preview: new Gfx() }, light: { mask: { preview: new Gfx() } } };
    info = S.sourceInfo(source(6, [stone]));
    canvas.primary = {};
    const mesh = tex => ({ texture: tex, anchor: { x: 0.5, y: 0.5 }, localTransform: { tag: tex }, parent: canvas.primary });
    flier = Object.assign(new Token(21, 15), { center: { x: 0, y: 300 }, mesh: mesh("flier.webp"), isVisible: true });
    const lurker = Object.assign(new Token(1, 0), { center: { x: 50, y: 300 }, mesh: mesh("lurker.webp"), isVisible: false });
    const outside = Object.assign(new Token(6, 0), { center: { x: 0, y: -300 }, mesh: mesh("outside.webp"), isVisible: true });
    canvas.tokens = { placeables: [flier, lurker, outside] };
  });
  it("only the token in a strip that Foundry says is seen", () => {
    expect(S.revealSeenTokens(vision, [info])).toBe(1);
  });
  it("a sprite of its own art, placed exactly like its mesh", () => {
    [sp] = vision.sight.preview.kids;
    expect(sp).toBeTruthy();
    expect(sp.texture).toBe("flier.webp");
    expect(sp.matrix?.tag).toBe("flier.webp");
    expect(sp.ax).toBe(0.5);
  });
  it("the art's alpha written as the mask's red (one shared filter)", () => {
    expect(sp.filters?.[0]?.fragment).toContain("vec4(a, 0.0, 0.0, a)");
    expect(filters).toBe(1);
  });
  it("on both preview graphics (shown, never explored)", () => {
    expect(vision.light.mask.preview.kids).toHaveLength(1);
  });
  it("cleared (removed and destroyed) before the next refresh", () => {
    S.clearSilhouettes();
    expect(vision.sight.preview.kids).toHaveLength(0);
    expect(sp.destroyed).toBeTruthy();
  });
  it("no art to show: nothing revealed (no square, no oval)", () => {
    const noArt = Object.assign(new Token(21, 15), { center: { x: 0, y: 300 }, isVisible: true });
    canvas.tokens = { placeables: [noArt] };
    expect(S.revealSeenTokens(vision, [info])).toBe(0);
    expect(vision.sight.preview.kids).toHaveLength(0);
  });
  it("the 15 ft flier over the 3 ft wall: seen (its top 21 is above the line)", () => {
    try {
      expect(S.tokenHidden({ ...source(6, [stone]) }, flier, { x: 0, y: 300 })).toBe(false);
    } finally {
      canvas.tokens = { placeables: [] };
    }
  });
});

describe("0.3.2: something floating behind a raised partition, seen from below it", () => {
  // Eye 6 on the ground, partition 10..20 at 500 px; a token at 13 ft (top 19) just past it.
  const part = wallEdge(wall("part", 10, 20), -500, 500, 500, 500);
  const vs = source(6, [part]);
  const at = (elev, top, y = 540) => S.tokenHidden(vs, new Token(top, elev), { x: 0, y });
  it("13 ft flier (13..19) just behind the 10-20 ft partition, eye 6: wholly behind it: hidden", () => {
    expect(at(13, 19)).toBe(true);
  });
  it("a 6 ft token on the ground there: seen under the partition", () => {
    expect(at(0, 6)).toBe(false);
  });
  it("one at 25 ft: seen over it", () => {
    expect(at(25, 31)).toBe(false);
  });
  it("the 13 ft flier 1500 px back: the line under the partition is at 18 ft there, above its feet: seen under it", () => {
    expect(at(13, 19, 1500)).toBe(false);
  });
  it("the rule itself (raised wall, eye below)", () => {
    expect(g.hiddenBehind(o, 6, { a: { x: -500, y: 500 }, b: { x: 500, y: 500 }, bottom: 10, top: 20 }, { x: 0, y: 540 }, 13, 19)).toBeTruthy();
  });
  it("and still the same for an eye above (0.2's case)", () => {
    expect(g.hiddenBehind(o, 56, { a: { x: -500, y: 295 }, b: { x: 500, y: 295 }, bottom: 10, top: 20 }, { x: 0, y: 400 }, 0, 6)).toBeTruthy();
  });
});

describe("(6) sector culling gives the same picture", () => {
  const walls = [stone, wallEdge(wall("far", null, 3), -500, 1500, 500, 1500), wallEdge(wall("side", null, 3), -1500, -500, -1500, 500)];
  const inf = S.sourceInfo(source(6, walls));
  const qs = K.stripQuads(inf);
  // a shape that stops short of the far wall (a tall wall at y 800 in the way)
  const shape = [-2000, -2000, 2000, -2000, 2000, 800, -2000, 800];
  const culled = K.cutPolygon(shape, qs, o);
  const plain = K.cutPolygon(shape, qs.map(q => [...q]), o);   // without .near: nothing skipped
  let diff = 0;
  for (let x = -1990; x < 2000; x += 53) for (let y = -1990; y < 800; y += 47) if (visible(culled, x, y) !== visible(plain, x, y)) diff++;
  it(`culling strips beyond what a slice reaches changes nothing (${diff} differences)`, () => {
    expect(diff).toBe(0);
    expect(qs.every(q => Number.isFinite(q.near))).toBe(true);
  });
});

describe("one-way walls (0.3.3): no strip from the side the wall lets sight through", () => {
  const oneWay = dir => wallEdge(wall(`ow${dir}`, null, 3), -500, 200, 500, 200, { direction: dir });
  const n = dir => S.sourceInfo(source(6, [oneWay(dir)])).walls.length;
  const eyeSide = oneWay(1).orientPoint(o);
  it("a two-way low wall: a strip", () => {
    expect(n(0)).toBe(1);
  });
  it("a one-way low wall: a strip from the side it blocks, none from the other (core's rule)", () => {
    expect(n(eyeSide)).toBe(0);
    expect(n(3 - eyeSide)).toBe(1);
  });
});

describe("0.4: Slow Doors' door pieces throw strips like walls", () => {
  // An open Swing leaf, 8 ft, from (-50, 200) to (50, 200), no wall behind it (object null).
  const leaf = (extra = {}, bounds = { bottom: null, top: 8, frame: 3 }) =>
    Object.assign(wallEdge(null, -50, 200, 50, 200, { id: "slow-doors-W1-leaf0", ...extra }), { slowDoorsPieceBounds: bounds });
  const strips = (edge, eye = 10) => S.sourceInfo(source(eye, [edge])).walls;
  let edges, vs, before;
  it("8 ft leaf, eye 10: a strip like an 8 ft wall (out to 10/2 = 5 x)", () => {
    const w = strips(leaf());
    expect(w).toHaveLength(1);
    expect(w[0].piece).toBeTruthy();
    expect(w[0].top).toBe(8);
    expect(w[0].bottom).toBe(-Infinity);
    expect(w[0].kFar).toBeNear(5);
  });
  it("eye below its top: no strip (Slow Doors blocks it)", () => {
    expect(strips(leaf(), 6)).toHaveLength(0);
  });
  it("reveal funnels: left alone", () => {
    expect(strips(Object.assign(leaf(), { slowDoorsReveal: {} }))).toHaveLength(0);
  });
  it("light-only copies: left alone", () => {
    expect(strips(Object.assign(leaf(), { slowDoorsLight: true }))).toHaveLength(0);
  });
  it("a piece that doesn't block sight: no strip", () => {
    expect(strips(leaf({ sight: 0 }))).toHaveLength(0);
  });
  it("raised Door Bottom 3 ft: the floor shows under it first (kNear 10/7), then the strip", () => {
    const w = strips(leaf({}, { bottom: 3, top: 8, frame: 1 }));
    expect(w).toHaveLength(1);
    expect(w[0].kNear).toBeNear(10 / 7);
  });
  it("a Slow Doors edge with no piece bounds: left alone", () => {
    const noBand = Object.assign(wallEdge(null, -50, 200, 50, 200, { id: "slow-doors-W1-x" }), { heightBounds: { bottom: 0, top: 8 } });
    expect(strips(noBand)).toHaveLength(0);
  });
  // Pieces move every frame: each change of the edge epoch makes cached strips stale.
  it("same line of sight, no door news: cached", () => {
    edges = [leaf()];
    vs = source(10, []); vs.los.level.edges = { getEdges: () => new Set(edges) };
    before = S.sourceInfo(vs);
    edges[0] = Object.assign(wallEdge(null, -50, 300, 50, 300, { id: "slow-doors-W1-leaf0" }), { slowDoorsPieceBounds: { bottom: null, top: 8 } });
    expect(S.sourceInfo(vs)).toBe(before);
  });
  it("after the edges changed: worked out again with the leaf where it is now", () => {
    R.edgesChanged();
    const after = S.sourceInfo(vs);
    expect(after).not.toBe(before);
    expect(after.walls[0].a.y).toBe(300);
  });
  // and a piece hides a short token behind it, like a wall
  it("a 2 ft token just behind the 8 ft leaf, eye 10: hidden", () => {
    expect(S.tokenHidden(source(10, [leaf()]), new Token(2, 0), { x: 0, y: 260 })).toBe(true);
  });
});

describe("0.4.1: Slow Doors' lintels (the wall above an open doorway) keep the wall's strip", () => {
  // A 20 ft wall with a doorway 0..8 ft, 200 px ahead; eye 30.
  const lintel = (n, bounds) => Object.assign(wallEdge(null, -50, 200, 50, 200, { id: `slow-doors-W1-lintel${n}` }), { slowDoorsPieceBounds: { lintel: true, ...bounds } });
  const above = lintel(0, { bottom: 8, top: 20, floor: 0 });
  it("open door, eye 30: floor seen through the doorway to 30/22 x, the lintel's strip from there to 3 x", () => {
    const w = S.sourceInfo(source(30, [above])).walls;
    expect(w).toHaveLength(1);
    expect(w[0].lintel).toBeTruthy();
    expect(w[0].kNear).toBeNear(30 / 22);
    expect(w[0].kFar).toBeNear(3);
  });
  it("door closed (the real wall): the same far edge, 3 x: the strip doesn't pop", () => {
    const closed = wallEdge(wall("W1", null, 20), -50, 200, 50, 200);
    expect(S.sourceInfo(source(30, [closed])).walls[0].kFar).toBeNear(3);
  });
  it("eye 15 inside the lintel's band: no strip (Slow Doors includes the lintel in the sweep)", () => {
    expect(S.sourceInfo(source(15, [above])).walls).toHaveLength(0);
  });
  it("eye 6 under the lintel: no floor strip; in the token test as a raised wall", () => {
    const info6 = S.sourceInfo(source(6, [above]));
    expect(info6.walls).toHaveLength(0);
    expect(info6.overhead).toHaveLength(1);
  });
  it("a token floating at 9-15 ft just through the doorway, eye 6: wholly behind the lintel: hidden", () => {
    expect(S.tokenHidden(source(6, [above]), new Token(15, 9), { x: 0, y: 230 })).toBe(true);
  });
  // A raised doorway 4..8 ft: the lintel below it too
  it("raised doorway: the lintel below hides the floor up to 30/26 x, the doorway shows to 30/22 x, then the upper strip", () => {
    const below = lintel(1, { bottom: null, top: 4 });
    const w = S.sourceInfo(source(30, [above, lintel(0, { bottom: 8, top: 20 }), below].slice(1))).walls;
    expect(w).toHaveLength(2);
    expect(w.some(x => x.top === 4 && x.kNear === 1 && near(x.kFar, 30 / 26))).toBe(true);
  });
  it("a lintel with no sight: no strip", () => {
    expect(S.sourceInfo(source(30, [Object.assign(lintel(2, { bottom: 8, top: 20 }), { sight: 0 })])).walls).toHaveLength(0);
  });
});

describe("0.4.2: one eye per line of sight (the door pop)", () => {
  // Closed: a raised wall 8..108 with the eye inside its band is see-under's
  // (the sweep's eye). Open: the lower lintel 8..11.5 is a strip. Both must
  // use the eye that line of sight was swept with.
  const low = Object.assign(wallEdge(null, -50, 200, 50, 200, { id: "slow-doors-door-lintel1" }), { slowDoorsPieceBounds: { bottom: 8, top: 11.5, lintel: true } });
  it("closed: see-under pushes the wall to 20/12 x and records the sweep's eye", () => {
    const Wd = wall("door", 8, 108), real = wallEdge(Wd, -50, 200, 50, 200);
    const sw = sweep(o, new Token(20, 15), [real]);
    seeUnder(sw);
    expect(sweptEye(sw)).toBe(20);
    expect(reach(o, 90, sw.edges)).toBeNear(200 * 20 / 12);
  });
  it("open: the lower lintel's strip starts at 20/12 x, exactly where the closed wall's push ended (the sweep's eye, not the live one)", () => {
    const vs = source(21, [low]);       // the token's live eye says 21 for a moment...
    recordEye(vs.los, 20);                // ...but this line of sight was swept with 20
    const w = S.sourceInfo(vs).walls[0];
    expect(w).toBeTruthy();
    expect(w.kNear).toBeNear(20 / 12);
  });
  it("no eye recorded on the sweep: the token's live eye", () => {
    const vs2 = source(21, [low]);
    expect(S.sourceInfo(vs2).walls[0].kNear).toBeNear(21 / 13);
  });
});

describe("benchmark helper: fresh every time, at any quality", () => {
  it("measureStrips: one strip from one low wall, cut, at high and low", () => {
    const vs = source(6, [stone]);
    const a = S.measureStrips(vs, "high"), b = S.measureStrips(vs, "low");
    expect(a).toBeTruthy();
    expect(a.strips).toBe(1);
    expect(a.walls).toBe(1);
    expect(a.pieces).toBeGreaterThan(0);
    expect(Number.isFinite(a.ms)).toBe(true);
    expect(b.strips).toBe(1);
  });
});

describe("(5) the outline view", () => {
  const drawn = [];
  let O;
  beforeAll(async () => {
    globalThis.PIXI.Graphics = class { constructor() { this.destroyed = false; } clear() { drawn.length = 0; return this; } lineStyle() { return this; } drawPolygon(p) { drawn.push(["poly", p.length]); return this; } moveTo() { drawn.push(["move"]); return this; } lineTo() { return this; } };
    canvas.interface = { addChild(c) { c.parent = this; } };
    canvas.stage = { scale: { x: 1 } };
    const ctl = source(6, [stone]); ctl.object.controlled = true;
    recordPushed(ctl.los, wallEdge(W, -100, 600, 100, 600), 3);
    canvas.effects = { visionSources: new Map([["c", ctl]]) };
    O = await import("../../overlay.js");
  });
  it("on: the controlled token's strip and its pushed wall outlined", () => {
    settings.outlines = "controlled"; O.drawOverlay();
    expect(drawn.filter(d => d[0] === "poly")).toHaveLength(1);
    expect(drawn.some(d => d[0] === "move")).toBe(true);
  });
  it("off: cleared", () => {
    settings.outlines = "off"; O.drawOverlay();
    expect(drawn).toHaveLength(0);
  });
});
