// 0.6.1: the lean fades with distance; the eye from the token's Z size.
import { describe, it, expect, beforeAll } from "vitest";
import { createRequire } from "node:module";
import { settings } from "./stubs.mjs";
globalThis.ClipperLib = createRequire(import.meta.url)("clipper-lib");
const L = await import("../../lean.js");
const SW = await import("../../sight-wrappers.js");

canvas.dimensions = { size: 100, distance: 5 };   // 20 px a foot; Lean Range 20 ft = 400 px

describe("lean fade", () => {
  it("full at the wall, none at 20 ft and beyond", () => {
    expect(L.leanFade(0)).toBeNear(1);
    expect(L.leanFade(400)).toBeNear(0);
    expect(L.leanFade(600)).toBeNear(0);
  });
  it("half at 10 ft, most of it at 5 ft", () => {
    expect(L.leanFade(200)).toBeNear(0.5);
    expect(L.leanFade(100)).toBeGreaterThan(0.8);
  });
  it("a wall 20 ft away: no lean at all", () => {
    const far = L.leanToward({ x: 0, y: 0 }, { x: -500, y: 400 }, { x: 500, y: 400 }, 40);
    expect(far.y).toBeNear(0);
  });
  it("a wall 3 ft away: nearly the full lean", () => {
    const close = L.leanToward({ x: 0, y: 0 }, { x: -500, y: 60 }, { x: 500, y: 60 }, 40);
    expect(close.y).toBeGreaterThan(35);
    expect(close.y).toBeLessThan(40);
  });
  it("Lean Range 0: no fade", () => {
    settings.leanRange = 0;
    try {
      expect(L.leanToward({ x: 0, y: 0 }, { x: -500, y: 400 }, { x: 500, y: 400 }, 40).y).toBeNear(40);
    } finally {
      delete settings.leanRange;
    }
  });
});

describe("eye from Z", () => {
  const doc = (o) => ({ elevation: 0, width: 1, height: 1, depth: 1, texture: { scaleX: 1, scaleY: 1 }, flags: {}, ...o });
  const eye = d => SW.eye({ document: d });
  beforeAll(() => {
    canvas.scene.dimensions = { distance: 5 };
  });
  it("Z 2: 8.9 ft, Z 0.5: 2.2 ft, Z 1: 4.45 ft", () => {
    expect(eye(doc({ depth: 2 }))).toBeNear(8.9);
    expect(eye(doc({ depth: 0.5 }))).toBeNear(2.225);
    expect(eye(doc({}))).toBeNear(4.45);
  });
  it("on top of its elevation", () => {
    expect(eye(doc({ depth: 2, elevation: 10 }))).toBeNear(18.9);
  });
  it("its own Token Height wins", () => {
    expect(eye(doc({ depth: 2, elevation: 10, flags: { "wall-profile": { tokenHeight: 3 } } }))).toBe(13);
  });
  it("no Z: the larger of X and Y", () => {
    expect(eye(doc({ width: 2, height: 2, depth: undefined }))).toBeNear(8.9);
  });
  it("setting off: X and Y", () => {
    settings.eyeFromDepth = false;
    try {
      expect(eye(doc({ depth: 0.5 }))).toBeNear(4.45);
    } finally {
      delete settings.eyeFromDepth;
    }
  });
  it("Default Token Height: Z scales it", () => {
    settings.autoTokenHeight = false;
    try {
      expect(eye(doc({ depth: 0.5 }))).toBeNear(3);
    } finally {
      delete settings.autoTokenHeight;
    }
  });
  it("a TokenDocument works as well as a Token", () => {
    expect(SW.eye(doc({ depth: 2 }))).toBeNear(8.9);
  });
});
