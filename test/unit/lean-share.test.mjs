// 0.6.4: the lean's fade on the API, for Wall Murals.
import { describe, it, expect } from "vitest";
import { settings } from "./stubs.mjs";
const L = await import("../../scripts/height-model/lean.js");
canvas.dimensions = { size: 100, distance: 5 };   // 20 px a foot; range 20 ft = 400 px
const src = { los: { origin: { x: 0, y: 0 } } };
const at = y => L.leanShare(src, { x: -500, y }, { x: 500, y });

describe("lean share", () => {
  it("1 at the wall, 0.5 at 10 ft, 0 from 20 ft", () => {
    expect(at(0.001)).toBeNear(1, 1e-3);
    expect(at(200)).toBeNear(0.5);
    expect(at(400)).toBe(0);
    expect(at(800)).toBe(0);
  });
  it("Lean off: 0", () => {
    settings.lean = false;
    try {
      expect(at(10)).toBe(0);
    } finally {
      delete settings.lean;
    }
  });
  it("range 0 (no fade): 1", () => {
    settings.leanRange = 0;
    try {
      expect(at(800)).toBe(1);
    } finally {
      delete settings.leanRange;
    }
  });
  it("no source position: 0", () => {
    expect(L.leanShare({}, { x: 0, y: 0 }, { x: 1, y: 0 })).toBe(0);
  });
  it("settings: on, inset 0.5, range 20", () => {
    const s = L.leanSettings();
    expect(s.on).toBe(true);
    expect(s.inset).toBe(0.5);
    expect(s.range).toBe(20);
  });
});
