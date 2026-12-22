// 0.5.0: wall heights from the canvas wheel; outlines for every token.
import { describe, it, expect, beforeAll } from "vitest";
import { settings, drawnCanvas } from "./stubs.mjs";
const hooks = {}; globalThis.Hooks = { on: (n, f) => (hooks[n] ??= []).push(f), callAll() {} };
const WS = await import("../../scripts/ui/wall-scroll.js");
const { recordPushed } = await import("../../scripts/height-model/sweeps.js");
const { stepBounds } = WS;

describe("stepping", () => {
  it("top up two", () => {
    expect(stepBounds({ bottom: 8, top: 20 }, "top", 2, 0)).toEqual({ bottom: 8, top: 22 });
  });
  it("top stops at the bottom", () => {
    expect(stepBounds({ bottom: 8, top: 20 }, "top", -15, 0)).toEqual({ bottom: 8, top: 8 });
  });
  it("no-limit top, first notch down: 10 above the floor", () => {
    expect(stepBounds({ bottom: -Infinity, top: Infinity }, "top", -1, 0)).toEqual({ bottom: -Infinity, top: 10 });
  });
  it("no-limit top over a raised bottom: from 10 above it", () => {
    expect(stepBounds({ bottom: 8, top: Infinity }, "top", -3, 0)).toEqual({ bottom: 8, top: 16 });
  });
  it("no-limit top, up: stays", () => {
    expect(stepBounds({ bottom: 8, top: Infinity }, "top", 2, 0)).toEqual({ bottom: 8, top: Infinity });
  });
  it("no-limit bottom, first notch up: on the floor", () => {
    expect(stepBounds({ bottom: -Infinity, top: 20 }, "bottom", 1, 0)).toEqual({ bottom: 0, top: 20 });
  });
  it("...from the level's floor", () => {
    expect(stepBounds({ bottom: -Infinity, top: 20 }, "bottom", 3, 10)).toEqual({ bottom: 12, top: 20 });
  });
  it("bottom down past the floor: no limit again", () => {
    expect(stepBounds({ bottom: 1, top: 20 }, "bottom", -2, 0)).toEqual({ bottom: -Infinity, top: 20 });
  });
  it("a bottom already below the floor moves normally", () => {
    expect(stepBounds({ bottom: -5, top: 20 }, "bottom", 1, 0)).toEqual({ bottom: -4, top: 20 });
  });
  it("bottom stops at the top", () => {
    expect(stepBounds({ bottom: 18, top: 20 }, "bottom", 5, 0)).toEqual({ bottom: 20, top: 20 });
  });
  it("no float noise", () => {
    expect(stepBounds({ bottom: 0.1, top: 20.2 }, "top", -1, 0)).toEqual({ bottom: 0.1, top: 19.2 });
  });
});

const saved = [];
const sharedScene = { updateEmbeddedDocuments: async (t, u) => saved.push([t, u]) };
function wallFor(id, bottom, top, { controlled = false, canEdit = true } = {}) {
  const label = { name: "wall-profile-label", text: "" };
  const scene = sharedScene;
  return { controlled, line: { children: [label] }, label,
    document: { id, parent: scene, flags: { "wall-profile": { bottom, top } }, canUserModify: () => canEdit } };
}
const view = { id: "board" };
const a = wallFor("a", 8, 20, { controlled: true }), b = wallFor("b", null, 30, { controlled: true }), c = wallFor("c", 0, 10);
globalThis.canvas = drawnCanvas({ level: { elevation: { base: 0 } }, app: { view }, walls: { active: true, hover: a, controlled: [a, b], placeables: [] } });
let stopped = 0;
const wheel = (o) => ({ target: view, deltaX: 0, deltaY: 0, deltaMode: 0, shiftKey: false, altKey: false, ctrlKey: false, metaKey: false, preventDefault() {}, stopImmediatePropagation() { stopped++; }, ...o });
const O = await import("../../scripts/ui/overlay.js");
const { advanceEdgeEpoch } = await import("../../scripts/host/edge-epoch.js");

describe("the wheel", () => {
  it("no modifier: Foundry's zoom", () => {
    expect(WS.onWheel(wheel({ deltaY: -100 }))).toBe(false);
  });
  it("Shift + wheel over a hovered wall: taken", () => {
    expect(WS.onWheel(wheel({ deltaY: -100, shiftKey: true }))).toBe(true);
    expect(stopped).toBe(1);
  });
  it("both selected walls' tops up one, labels at once", () => {
    expect(a.label.text).toBe("21 / 8");
    expect(b.label.text).toBe("31 / -Inf");
  });
  it("Alt + wheel: bottoms (a no-limit bottom scrolled down stays)", () => {
    WS.onWheel(wheel({ deltaY: 100, altKey: true }));
    expect(a.label.text).toBe("21 / 7");
    expect(b.label.text).toBe("31 / -Inf");
  });
  it("a small trackpad nudge: no step yet", () => {
    WS.onWheel(wheel({ deltaY: -30, shiftKey: true }));
    expect(a.label.text).toBe("21 / 7");
  });
  it("...until a notch's worth adds up", () => {
    WS.onWheel(wheel({ deltaY: -70, shiftKey: true }));
    expect(a.label.text).toBe("22 / 7");
  });
  it("Shift turning the wheel sideways still counts", () => {
    WS.onWheel(wheel({ deltaX: -100, shiftKey: true }));
    expect(a.label.text).toBe("23 / 7");
  });
  describe("saved", () => {
    let updates;
    beforeAll(async () => {
      await WS.save();
      updates = saved.at(-1)?.[1] ?? [];
    });
    it("one save for both walls, in Wall Profile's flags", () => {
      expect(saved).toHaveLength(1);
      expect(updates).toHaveLength(2);
      expect(updates.find(u => u._id === "a")["flags.wall-profile.top"]).toBe(23);
      expect(updates.find(u => u._id === "a")["flags.wall-profile.bottom"]).toBe(7);
    });
    it("no limit saved as null", () => {
      expect(updates.find(u => u._id === "b")["flags.wall-profile.bottom"]).toBeNull();
    });
  });
  it("hovering an unselected wall: only that wall", async () => {
    canvas.walls.hover = c;
    WS.onWheel(wheel({ deltaY: -100, shiftKey: true }));
    expect(c.label.text).toBe("11 / 0");
    expect(a.label.text).toBe("23 / 7");
    await WS.save();
  });
  it("a wall you can't change: left to Foundry", () => {
    canvas.walls.hover = wallFor("d", 0, 10, { canEdit: false });
    expect(WS.onWheel(wheel({ deltaY: -100, shiftKey: true }))).toBe(false);
  });
  it("no hovered wall: left to Foundry", () => {
    canvas.walls.hover = null;
    expect(WS.onWheel(wheel({ deltaY: -100, shiftKey: true }))).toBe(false);
  });
  it("another layer: left alone", () => {
    canvas.walls.hover = c; canvas.walls.active = false;
    expect(WS.onWheel(wheel({ deltaY: -100, shiftKey: true }))).toBe(false);
  });
  it("not over the canvas: left alone", () => {
    canvas.walls.active = true;
    expect(WS.onWheel(wheel({ deltaY: -100, shiftKey: true, target: {} }))).toBe(false);
  });
  it("Ctrl (pinch zoom): left alone", () => {
    expect(WS.onWheel(wheel({ deltaY: -100, shiftKey: true, ctrlKey: true }))).toBe(false);
  });
  it("setting off: left alone", () => {
    settings.scrollHeights = false;
    try {
      expect(WS.onWheel(wheel({ deltaY: -100, shiftKey: true }))).toBe(false);
    } finally {
      delete settings.scrollHeights;
    }
  });
});

describe("outlines mode", () => {
  it("Every token is GM only", () => {
    settings.outlines = "all"; game.user.isGM = false;
    expect(O.outlineMode()).toBe("controlled");
  });
  it("GM: every token", () => {
    game.user.isGM = true;
    expect(O.outlineMode()).toBe("all");
  });
});

describe("every token: a private vision for a token not seeing, destroyed when not needed", () => {
  const made = [];
  const drawn = [];
  beforeAll(() => {
    globalThis.CONFIG = { Canvas: { visionSourceClass: class { constructor(o) { this.o = o; made.push(this); } initialize() { this.los = {}; recordPushed(this.los, { a: { x: 0, y: 0 }, b: { x: 1, y: 1 } }, 2); } destroy() { this.destroyed = true; } } } };
    globalThis.PIXI.Graphics = class { clear() { drawn.length = 0; } lineStyle(w, c, a) { drawn.push(["style", c, a]); } drawPolygon() {} moveTo() { drawn.push(["move"]); } lineTo() {} };
    canvas.interface = { addChild(g) { g.parent = this; } };
    canvas.stage = { scale: { x: 1 } };
    canvas.effects = { visionSources: new Map() };
    const other = { id: "t2", name: "T2", center: { x: 0, y: 0 }, document: { elevation: 0, sight: { enabled: true }, flags: { "wall-profile": { tokenHeight: 6 } } }, _getVisionSourceData: () => ({}) };
    canvas.tokens = { placeables: [other] };
  });
  it("a token not seeing: its own vision worked out, outlined fainter", () => {
    O.drawOverlay();
    expect(made).toHaveLength(1);
    expect(drawn.some(d => d[0] === "move")).toBe(true);
    expect(drawn.some(d => d[0] === "style" && d[2] < 0.6)).toBe(true);
  });
  it("kept while nothing moves", () => {
    O.drawOverlay();
    expect(made).toHaveLength(1);
  });
  it("a wall changed: worked out again, the old one destroyed", () => {
    advanceEdgeEpoch(); O.drawOverlay();
    expect(made).toHaveLength(2);
    expect(made[0].destroyed).toBe(true);
  });
  it("off: private vision dropped", () => {
    settings.outlines = "off"; O.drawOverlay();
    expect(made[1].destroyed).toBe(true);
  });
});
