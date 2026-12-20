// 0.4.9: the wall's configuration window keeps the wall live; labels on core's copy.
import { describe, it, expect, beforeAll } from "vitest";
import { settings } from "./stubs.mjs";
const W = await import("../../scripts/ui/wall-config.js");

describe("live Wall Points: no copy drawn (core's own non-preview result), else calls through", () => {
  let called = 0;
  const wallDoc = { documentName: "Wall", id: "w1", clone(data) { return { cloneOf: "w1", data }; } };
  const sheet = { document: wallDoc };
  it("on (default): a clone that is never drawn, no copy", () => {
    const p = W.createPreviewWrapper.call(sheet, () => { called++; return "copy"; }, { x: 1 });
    expect(called).toBe(0);
    expect(p.cloneOf).toBe("w1");
    expect(p._destroyed).toBe(true);
    expect(p.data.x).toBe(1);
  });
  it("off: Foundry's copy", () => {
    settings.liveWallPoints = false;
    try {
      expect(W.createPreviewWrapper.call(sheet, () => "copy", {})).toBe("copy");
    } finally {
      settings.liveWallPoints = true;
    }
  });
  it("other windows: Foundry's copy", () => {
    expect(W.createPreviewWrapper.call({ document: { documentName: "Token" } }, () => "copy", {})).toBe("copy");
  });
  it("clone fails: Foundry's copy", () => {
    expect(W.createPreviewWrapper.call({ document: { documentName: "Wall", clone() { throw new Error("x"); } } }, () => "copy", {})).toBe("copy");
  });
});

describe("labels on the copy", () => {
  class Text { constructor(t, style) { this.text = t; this.style = style; this.anchor = { set() {} }; this.position = { set: (x, y) => { this.x = x; this.y = y; } }; } destroy() { this.destroyed = true; } }
  const line = { children: [], addChild(c) { this.children.push(c); }, removeChild(c) { this.children = this.children.filter(x => x !== c); } };
  const copy = { isPreview: true, _previewType: "config", line, _getWallColor: () => 0xabcdef,
    document: { c: [0, 0, 100, 0], flags: { "wall-profile": { bottom: 8, top: 108 } } } };
  let label;
  beforeAll(() => {
    globalThis.foundry.canvas.containers = { PreciseText: Text };
    globalThis.CONFIG = { canvasTextStyle: { clone: () => ({ fontSize: 24 }) } };
  });
  it("copy labelled", () => {
    expect(W.labelPreview(copy)).toBe(true);
    expect(line.children).toHaveLength(1);
  });
  it("label text, size, colour and place", () => {
    label = line.children[0];
    expect(label.name).toBe("wall-profile-label");
    expect(label.text).toBe("108 / 8");
    expect(label.style.fontSize).toBe(16);
    expect(label.style.fill).toBe(0xabcdef);
    expect(label.x).toBe(50);
    expect(label.angle).toBe(0);
  });
  it("follows the sliders, one label", () => {
    copy.document.flags["wall-profile"].top = 50;   // a slider moved: core refreshes the copy
    W.labelPreview(copy);
    expect(line.children).toHaveLength(1);
    expect(label.text).toBe("50 / 8");
  });
  it("no heights: no label", () => {
    copy.document.flags["wall-profile"] = { bottom: null, top: null };
    W.labelPreview(copy);
    expect(line.children).toHaveLength(0);
    expect(label.destroyed).toBe(true);
  });
  it("no top: Inf", () => {
    copy.document.flags["wall-profile"] = { bottom: 8, top: null };
    W.labelPreview(copy);
    expect(line.children[0]?.text).toBe("Inf / 8");
  });
  it("Show Wall Heights off: none", () => {
    settings.wallLabels = false;
    try {
      W.labelPreview(copy);
      expect(line.children).toHaveLength(0);
    } finally {
      delete settings.wallLabels;
    }
  });
  it("real walls left to Wall#refresh", () => {
    const real = { isPreview: false, line: { children: [] }, document: copy.document };
    expect(W.labelPreview(real)).toBe(false);
  });
  it("drag copies left alone", () => {
    const dragged = { isPreview: true, _previewType: undefined, line: { children: [] }, document: copy.document };
    expect(W.labelPreview(dragged)).toBe(false);
  });
});
