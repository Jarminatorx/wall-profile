// Seen tokens drawn into Foundry's vision mask after its blur (host/vision-mask.js).
import { beforeEach, describe, expect, it, vi } from "vitest";
import "./stubs.mjs";

let M, order, mask, renderer;
const sprite = name => ({ name, destroyed: false, renderable: true, vertexData: new Float32Array(8), texture: { name, _uvs: { uvsFloat32: new Float32Array(8) } }, calculateVertices() {} });
class Buffer { constructor(data) { this.data = data; } update() {} }
class Geometry { buffers = {}; addAttribute(id, buffer) { this.buffers[id] = buffer; return this; } addIndex() { return this; } getBuffer(id) { return this.buffers[id]; } }
class Mesh { constructor(geometry, shader) { Object.assign(this, { geometry, shader }); } render() { order.push(this.shader.uniforms.uSampler.name); } }
Object.assign(globalThis.PIXI ??= {}, { Buffer, Geometry, Mesh, Shader: { from: () => ({ uniforms: {} }) }, Texture: { EMPTY: {} } });
beforeEach(async () => {
  vi.resetModules();
  M = await import("../../scripts/host/vision-mask.js");
  order = [];
  const rect = { clone: () => rect };
  renderer = { batch: { flush() {} }, renderTexture: { current: null, sourceFrame: rect, destinationFrame: rect, bind: target => { if (target) order.push("bind mask"); } } };
  mask = { renderable: true, renderDirty: true, autoRender: false, renderTexture: { resolution: 2 }, render() { order.push("blurred pass"); this.renderDirty = false; } };
  canvas.masks = { vision: mask };
});

describe("sprites drawn sharp into the vision mask", () => {
  it("left out of the blurred pass and drawn once after it", () => {
    const token = sprite("token");
    expect(M.hookVisionMask()).toBe(true);
    M.drawSharpInMask([token]);
    expect(token.renderable).toBe(false);
    mask.render(renderer);
    expect(order).toEqual(["blurred pass", "bind mask", "token"]);
    expect(token.renderable).toBe(false);
  });
  it("not drawn again over a mask Foundry keeps as it is", () => {
    M.hookVisionMask();
    M.drawSharpInMask([sprite("token")]);
    mask.render(renderer);
    mask.render(renderer);
    expect(order.filter(step => step === "token")).toHaveLength(1);
  });
  it("none given: Foundry's pass alone", () => {
    M.hookVisionMask();
    mask.render(renderer);
    expect(order).toEqual(["blurred pass"]);
  });
  it("no vision mask: not possible", () => {
    canvas.masks = {};
    expect(M.hookVisionMask()).toBe(false);
  });
});

describe("beside another module that wraps the mask's render", () => {
  const wrapOver = () => { const inner = mask.render; mask.render = function (...args) { inner.apply(this, args); order.push("mural"); }; return inner; };
  it("wrapped over ours: drawn once, before what it lays over the mask", () => {
    M.hookVisionMask();
    wrapOver();
    M.drawSharpInMask([sprite("token")]);
    for (let i = 0; i < 3; i++) { M.hookVisionMask(); mask.renderDirty = true; order.length = 0; mask.render(renderer); }
    expect(order).toEqual(["blurred pass", "bind mask", "token", "mural"]);
    const settled = mask.render;
    M.hookVisionMask();
    expect(mask.render).toBe(settled);
  });
  it("it puts back a render from before ours: hooked again", () => {
    const foundry = mask.render;
    M.hookVisionMask();
    mask.render = foundry;
    M.hookVisionMask();
    M.drawSharpInMask([sprite("token")]);
    mask.render(renderer);
    expect(order).toContain("token");
  });
});

it("drawing fails: the tokens go back into the blurred pass, and stay there", () => {
  const error = console.error;
  console.error = () => {};
  try {
    const token = { ...sprite("token"), calculateVertices() { throw new Error("lost"); } };
    M.hookVisionMask();
    M.drawSharpInMask([token]);
    mask.render(renderer);
    expect(token.renderable).toBe(true);
    expect(mask.renderDirty).toBe(true);
    expect(M.hookVisionMask()).toBe(false);
  } finally { console.error = error; }
});
