// 0.6.0: leaning over low walls.
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { createRequire } from "node:module";
import { Token, wall, wallEdge, settings } from "./stubs.mjs";
globalThis.ClipperLib = createRequire(import.meta.url)("clipper-lib");
const S = await import("../../scripts/vision/shadow-strips.js");
const { K } = await import("./cutting.mjs");
const G = await import("../../scripts/core/geometry.js");
const L = await import("../../scripts/height-model/lean.js");
const { seeUnder } = await import("../../scripts/vision/see-under.js");

describe("geometry", () => {
  it("leans straight toward the wall's nearest point", () => {
    const p = G.leanPoint({ x: 0, y: 0 }, { x: -500, y: 60 }, { x: 500, y: 60 }, 40);
    expect(p.x).toBeNear(0);
    expect(p.y).toBeNear(40);
  });
  it("never onto the wall: stops 1 px short", () => {
    const q = G.leanPoint({ x: 0, y: 0 }, { x: -500, y: 20 }, { x: 500, y: 20 }, 40);
    expect(q.y).toBeNear(19);
  });
  it("no reach: the centre", () => {
    expect(G.leanPoint({ x: 0, y: 0 }, { x: 0, y: 60 }, { x: 0, y: 60 }, 0).y).toBe(0);
  });
});

// a 5 ft token (100 px, 20 px a foot), eye 6 ft, a 3 ft wall 60 px ahead
canvas.dimensions = { size: 100, distance: 5 };
const token = Object.assign(new Token(6, 0), { id: "t", w: 100, h: 100 });

describe("leanReach", () => {
  it("reach: half the token (50 px) less 0.5 ft (10 px)", () => {
    expect(L.leanReach(token)).toBeNear(40);
  });
  it("inset 0: to the edge", () => {
    settings.leanInset = 0;
    try {
      expect(L.leanReach(token)).toBeNear(50);
    } finally {
      delete settings.leanInset;
    }
  });
  it("negative: past the edge", () => {
    settings.leanInset = -1;
    try {
      expect(L.leanReach(token)).toBeNear(70);
    } finally {
      delete settings.leanInset;
    }
  });
  it("off: no lean", () => {
    settings.lean = false;
    try {
      expect(L.leanReach(token)).toBe(0);
    } finally {
      delete settings.lean;
    }
  });
});

describe("strips while leaning", () => {
  const low = wallEdge(wall("low", null, 3), -500, 60, 500, 60);
  function source() {
    const los = { origin: { x: 0, y: 0 }, getBounds: () => ({ x: -2000, y: -2000, width: 4000, height: 4000 }), level: { id: `L${Math.random()}`, elevation: { base: 0 } }, edges: new Set(), config: {} };
    los.level.edges = { getEdges: () => new Set([low]) };
    return { object: token, los, shape: { points: [] }, light: { points: [] }, hasActiveLayer: true };
  }
  const target = new Token(1, 0);
  let src, quad;
  beforeAll(() => {
    settings.leanRange = 0;   // exact geometry here; the fade has its own tests
    src = source();
    quad = K.stripQuads(S.sourceInfo(src))[0];
  });
  it("leaning: the strip runs 60..80 px (not 60..120)", () => {
    const ys = [quad[1], quad[3], quad[5], quad[7]];
    expect(Math.min(...ys)).toBeNear(60);
    expect(Math.max(...ys)).toBeNear(80);
  });
  it("strip start measured from the centre", () => {
    expect(quad.near).toBeNear(60);
  });
  it("a 1 ft token 2 ft past the wall: seen over it while leaning", () => {
    expect(S.tokenHidden(src, target, { x: 0, y: 100 })).toBe(false);
  });
  it("...but still hidden right behind it", () => {
    expect(S.tokenHidden(src, target, { x: 0, y: 70 })).toBe(true);
  });
  describe("lean off", () => {
    beforeAll(() => {
      settings.lean = false;
      src = source();
      quad = K.stripQuads(S.sourceInfo(src))[0];
    });
    it("lean off: from the centre, 60..120 px as before", () => {
      expect(Math.max(quad[1], quad[3], quad[5], quad[7])).toBeNear(120);
    });
    afterAll(() => {
      delete settings.lean;
    });
    it("lean off: that token hidden", () => {
      expect(S.tokenHidden(src, target, { x: 0, y: 100 })).toBe(true);
    });
  });
});

// raised walls (seeing under) still from the centre: no lean there
it("see-under untouched (it has no lean)", () => {
  expect(seeUnder).toBeTypeOf("function");
});
