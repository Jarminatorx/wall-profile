// 0.6.3: filled holes in the revealed art.
import { describe, it, expect } from "vitest";
import "./stubs.mjs";
const R = await import("../../scripts/vision/token-reveal.js");

// A 12 × 12 image: a solid disc-ish block with two 2-px "eyes", an open notch
// from the edge, and a big enclosed space.
function img(rows) { const h = rows.length, w = rows[0].length, a = new Uint8Array(w * h); rows.forEach((r, y) => [...r].forEach((c, x) => a[y * w + x] = c === "#" ? 255 : 0)); return { a, w, h }; }

describe("fillHoles", () => {
  const t = img([
    "............",
    "..########..",
    ".##########.",
    ".##..##..##.",
    ".##..##..##.",
    ".##########.",
    ".#####.####.",
    ".#####.####.",
    "..####.###..",
    "...###.##...",
    "............",
    "............"]);
  const n = R.fillHoles(t.a, t.w, t.h, 128, 0.05);
  it("the two enclosed eyes are filled (8 px)", () => {
    expect(n).toBe(8);
    expect(t.a[3 * 12 + 3]).toBe(255);
    expect(t.a[4 * 12 + 8]).toBe(255);
  });
  it("an open notch reaching the edge stays see-through", () => {
    expect(t.a[6 * 12 + 6]).toBe(0);
    expect(t.a[9 * 12 + 6]).toBe(0);
  });
  it("outside the outline: unchanged", () => {
    expect(t.a[0]).toBe(0);
    expect(t.a[11 * 12 + 11]).toBe(0);
  });
  it("a big enclosed space (a ring's middle) stays open", () => {
    const ring = img([
      "##########",
      "#........#",
      "#........#",
      "#........#",
      "#........#",
      "##########"]);
    expect(R.fillHoles(ring.a, ring.w, ring.h, 128, 0.05)).toBe(0);
    expect(ring.a[2 * 10 + 4]).toBe(0);
  });
  it("a faint pixel inside counts as a hole", () => {
    const semi = new Uint8Array([255, 255, 255, 255, 60, 255, 255, 255, 255]);
    expect(R.fillHoles(semi, 3, 3, 128, 0.5)).toBe(1);
    expect(semi[4]).toBe(255);
  });
});

describe("revealTexture", () => {
  it("no base texture: as it is", () => {
    expect(R.revealTexture({}).sx).toBe(1);
  });
});
