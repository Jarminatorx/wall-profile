// 0.4.9: the wall's configuration window keeps the wall live; labels on core's copy.
import { settings, ok, done } from "./stubs.mjs";
const W = await import("../wall-config.js");

// Live Wall Points: no copy drawn (core's own non-preview result), else calls through
let called = 0;
const wallDoc = { documentName: "Wall", id: "w1", clone(data) { return { cloneOf: "w1", data }; } };
const sheet = { document: wallDoc };
const p = W.createPreviewWrapper.call(sheet, () => { called++; return "copy"; }, { x: 1 });
ok(called === 0 && p.cloneOf === "w1" && p._destroyed === true && p.data.x === 1, "on (default): a clone that is never drawn, no copy");
settings.liveWallPoints = false;
ok(W.createPreviewWrapper.call(sheet, () => "copy", {}) === "copy", "off: Foundry's copy");
settings.liveWallPoints = true;
ok(W.createPreviewWrapper.call({ document: { documentName: "Token" } }, () => "copy", {}) === "copy", "other windows: Foundry's copy");
ok(W.createPreviewWrapper.call({ document: { documentName: "Wall", clone() { throw new Error("x"); } } }, () => "copy", {}) === "copy", "clone fails: Foundry's copy");

// Labels on the copy
class Text { constructor(t, style) { this.text = t; this.style = style; this.anchor = { set() {} }; this.position = { set: (x, y) => { this.x = x; this.y = y; } }; } destroy() { this.destroyed = true; } }
globalThis.foundry.canvas.containers = { PreciseText: Text };
globalThis.CONFIG = { canvasTextStyle: { clone: () => ({ fontSize: 24 }) } };
globalThis.WallHeight._enableWallText = true;
const line = { children: [], addChild(c) { this.children.push(c); }, removeChild(c) { this.children = this.children.filter(x => x !== c); } };
const copy = { isPreview: true, _previewType: "config", line, _getWallColor: () => 0xabcdef,
  document: { c: [0, 0, 100, 0], flags: { "wall-profile": { bottom: 8, top: 108 } } } };
ok(W.labelPreview(copy) === true && line.children.length === 1, "copy labelled");
const label = line.children[0];
ok(label.name === "wall-height-text" && label.text === "108 / 8" && label.style.fontSize === 16 && label.style.fill === 0xabcdef && label.x === 50 && label.angle === 0, "Wall Height's text, size, colour and place");
copy.document.flags["wall-profile"].top = 50;   // a slider moved: core refreshes the copy
W.labelPreview(copy);
ok(line.children.length === 1 && label.text === "50 / 8", "follows the sliders, one label");
copy.document.flags["wall-profile"] = { bottom: null, top: null };
W.labelPreview(copy);
ok(line.children.length === 0 && label.destroyed, "no heights: no label (as Wall Height)");
copy.document.flags["wall-profile"] = { bottom: 8, top: null };
W.labelPreview(copy);
ok(line.children[0]?.text === "Inf / 8", "no top: Inf");
globalThis.WallHeight._enableWallText = false;
W.labelPreview(copy);
ok(line.children.length === 0, "Wall Height's labels off: none");
globalThis.WallHeight._enableWallText = true;
const real = { isPreview: false, line: { children: [] }, document: copy.document };
ok(W.labelPreview(real) === false, "real walls left to Wall Height");
const dragged = { isPreview: true, _previewType: undefined, line: { children: [] }, document: copy.document };
ok(W.labelPreview(dragged) === false, "drag copies left alone");
done();
