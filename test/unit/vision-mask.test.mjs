// Seen tokens drawn into Foundry's vision mask after its blur (host/vision-mask.js).
import { beforeEach, describe, expect, it, vi } from "vitest";
import "./stubs.mjs";

let M, order, mask, renderer;
const sprite = name => ({ name, destroyed: false, renderable: true, filters: [{}], render() { order.push(this.renderable ? name : `${name} (off)`); } });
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
  it("left out of the blurred pass and drawn once after it, at the mask's resolution", () => {
    const token = sprite("token");
    expect(M.hookVisionMask()).toBe(true);
    M.drawSharpInMask([token]);
    expect(token.renderable).toBe(false);
    mask.render(renderer);
    expect(order).toEqual(["blurred pass", "bind mask", "token"]);
    expect(token.renderable).toBe(false);
    expect(token.filters[0].resolution).toBe(2);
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
    const token = { ...sprite("token"), render() { throw new Error("lost"); } };
    M.hookVisionMask();
    M.drawSharpInMask([token]);
    mask.render(renderer);
    expect(token.renderable).toBe(true);
    expect(mask.renderDirty).toBe(true);
    expect(M.hookVisionMask()).toBe(false);
  } finally { console.error = error; }
});
