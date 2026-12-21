// Default Wall Height: walls with no top stop at it in sweeps and strips; the
// wall sheet, the wheel and the labels keep the stored bounds.
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { createRequire } from "node:module";
import { Token, wall, wallEdge, settings } from "./stubs.mjs";
globalThis.ClipperLib = createRequire(import.meta.url)("clipper-lib");
const hooks = {}, called = [];
globalThis.Hooks = { on: (n, f) => (hooks[n] ??= []).push(f), once: (n, f) => (hooks[n] ??= []).push(f), callAll: (n, ...a) => called.push([n, ...a]) };
canvas.level = { elevation: { base: 0 } };
canvas.dimensions = { size: 100, distance: 5 };
canvas.perception = { update() {} };

const H = { ...await import("../../scripts/vision/sight-wrappers.js"), ...await import("../../scripts/height-model/eye.js"), ...await import("../../scripts/height-model/sweeps.js"), ...await import("../../scripts/height-model/viewer.js") };
const S = await import("../../scripts/vision/shadow-strips.js");
const C = await import("../../scripts/ui/height-config.js");
const WS = await import("../../scripts/ui/wall-scroll.js");
const { registerSettings } = await import("../../scripts/host/settings.js");
const { makeApi } = await import("../../scripts/api.js");
const api = makeApi();

const yes = () => true;
const edge = (bottom, top) => ({ object: wall("w", bottom, top) });
const sweep = (b, t, level) => { const poly = level ? { level } : {}; H.recordSpan(poly, { b, t }); return poly; };
const blocks = (poly, e) => H.testEdgeInclusion.call(poly, yes, e);

beforeAll(() => { settings.defaultWallHeight = 10; });
afterAll(() => { delete settings.defaultWallHeight; });

describe("sweeps", () => {
  it("default 0: a wall with no top blocks an eye at any height", () => {
    settings.defaultWallHeight = 0;
    try {
      expect(blocks(sweep(12, 12), edge(0, null))).toBe(true);
    } finally {
      settings.defaultWallHeight = 10;
    }
  });
  it("default 10: an eye at 12 sees over a wall from 0", () => {
    expect(blocks(sweep(12, 12), edge(0, null))).toBe(false);
  });
  it("...an eye at 6 is blocked", () => {
    expect(blocks(sweep(6, 6), edge(0, null))).toBe(true);
  });
  it("counted from the wall's own bottom (5 to 15)", () => {
    expect(blocks(sweep(12, 12), edge(5, null))).toBe(true);
  });
  it("a wall's own top wins over the default", () => {
    expect(blocks(sweep(12, 12), edge(0, 11))).toBe(false);
    expect(blocks(sweep(10.5, 10.5), edge(0, 11))).toBe(true);
  });
  it("no bottom: counted from the sweep's level floor (20 to 30)", () => {
    expect(blocks(sweep(25, 25, { elevation: { base: 20 } }), edge(null, null))).toBe(true);
  });
  it("...an eye at 31 sees over it", () => {
    expect(blocks(sweep(31, 31, { elevation: { base: 20 } }), edge(null, null))).toBe(false);
  });
  it("...and from the viewed level's floor without one", () => {
    expect(blocks(sweep(25, 25), edge(null, null))).toBe(false);
  });
  it("Advanced Vision off: full height", () => {
    canvas.scene.flags["wall-profile"] = { advancedVision: false };
    try {
      expect(blocks(sweep(12, 12), edge(0, null))).toBe(true);
    } finally {
      canvas.scene.flags["wall-profile"] = {};
    }
  });
});

describe("shadow strips", () => {
  const token = Object.assign(new Token(19.5, 0), { id: "t", w: 100, h: 100 });
  function source(edges, base = 0) {
    const los = { origin: { x: 0, y: 0 }, getBounds: () => ({ x: -3000, y: -3000, width: 6000, height: 6000 }), level: { id: `L${Math.random()}`, elevation: { base } }, edges: new Set(), config: {} };
    los.level.edges = { getEdges: () => new Set(edges) };
    return { object: token, los, shape: { points: [] }, light: { points: [] }, hasActiveLayer: true };
  }
  it("strips: a wall with no top gets one at the default", () => {
    const info = S.sourceInfo(source([wallEdge(wall("s", 0, null), -500, 60, 500, 60)]));
    expect(info.walls).toHaveLength(1);
    expect(info.walls[0].top).toBe(10);
  });
  it("strips: no bottom, counted from the sight's level floor", () => {
    const info = S.sourceInfo(source([wallEdge(wall("f", null, null), -500, 60, 500, 60)], 5));
    expect(info.walls).toHaveLength(1);
    expect(info.walls[0].top).toBe(15);
  });
  it("strips: default 0, no strip", () => {
    settings.defaultWallHeight = 0;
    try {
      const info = S.sourceInfo(source([wallEdge(wall("z", 0, null), -500, 60, 500, 60)]));
      expect(info.walls).toHaveLength(0);
    } finally {
      settings.defaultWallHeight = 10;
    }
  });
  it("strips: Advanced Vision off, none", () => {
    settings.defaultWallHeight = 10;
    canvas.scene.flags["wall-profile"] = { advancedVision: false };
    try {
      expect(S.sourceInfo(source([wallEdge(wall("o", 0, null), -500, 60, 500, 60)]))).toBeNull();
    } finally {
      canvas.scene.flags["wall-profile"] = {};
    }
  });
});

describe("doors", () => {
  it("a door with no top: hidden from an eye above the default", () => {
    const viewer = new Token(12, 0);
    viewer.document.sight = { enabled: true };
    canvas.tokens = { controlled: [viewer], placeables: [] };
    try {
      H.updateCurrentTokenElevation();
      expect(H.doorVisible.call({ wall: { document: wall("d", 0, null).document, doorMeshes: [] } }, yes)).toBe(false);
    } finally {
      canvas.tokens.controlled = [];
    }
  });
});

describe("the api", () => {
  it("api.defaultWallHeight", () => {
    expect(api.defaultWallHeight()).toBe(10);
  });
  it("api.getWallBounds: effective, from the given level's floor", () => {
    const g = api.getWallBounds(wall("a", null, null), { level: { elevation: { base: 4 } } });
    expect(g.bottom).toBe(-Infinity);
    expect(g.top).toBe(14);
  });
  it("...the viewed level without a context", () => {
    expect(api.getWallBounds(wall("a", null, null)).top).toBe(10);
  });
  it("...a wall's own top unchanged", () => {
    expect(api.getWallBounds(wall("a", 2, 7)).top).toBe(7);
  });
});

describe("stored bounds where people edit heights", () => {
  it("wall sheet: the top stays blank", () => {
    let html = "";
    const root = Object.assign(new HTMLElement(), { querySelector: sel => (sel.includes('"door"') ? { closest: () => ({ insertAdjacentHTML: (_, h) => { html = h; } }) } : null) });
    C.renderWallConfig({ document: wall("c", 0, null).document, setPosition() {} }, root);
    expect(html).toMatch(/name="flags.wall-profile.top" value=""/);
  });
  it("labels: none on a wall with no heights of its own", () => {
    const line = { children: [], addChild(c) { this.children.push(c); }, removeChild() {} };
    H.wallRefresh.call({ line, coords: [0, 0, 10, 0], document: wall("l", null, null).document }, () => {});
    expect(line.children).toHaveLength(0);
  });
  it("wheel: a top with no limit steps from the stored bounds, not the default", async () => {
    const label = { name: "wall-profile-label", text: "" };
    const view = { id: "board" };
    const w = { controlled: false, line: { children: [label] }, document: { id: "sc", parent: null, flags: { "wall-profile": { bottom: 0, top: null } }, canUserModify: () => true } };
    settings.defaultWallHeight = 25;
    Object.assign(canvas, { app: { view }, walls: { active: true, hover: w, controlled: [] } });
    try {
      WS.onWheel({ target: view, deltaX: 0, deltaY: 100, deltaMode: 0, shiftKey: true, altKey: false, ctrlKey: false, metaKey: false, preventDefault() {}, stopImmediatePropagation() {} });
      expect(label.text).toBe("10 / 0");
      await WS.save();
    } finally {
      settings.defaultWallHeight = 10;
    }
  });
});

describe("the hook", () => {
  const registered = [];
  let entry;
  it("world setting, Number, 0 by default", () => {
    game.settings.register = (_, key, cfg) => registered.push({ key, cfg });
    registerSettings({ all: () => {}, sight: () => {}, redraw: () => {}, walls: () => {}, overlay: () => {} });
    entry = registered.find(r => r.key === "defaultWallHeight");
    expect(entry?.cfg.scope).toBe("world");
    expect(entry.cfg.type).toBe(Number);
    expect(entry.cfg.default).toBe(0);
  });
  it("a change calls wallProfile.defaultWallHeightChanged with the value", () => {
    entry.cfg.onChange(12);
    expect(called).toContainEqual(["wallProfile.defaultWallHeightChanged", 12]);
  });
  it("other settings call no hook", () => {
    registered.find(r => r.key === "lean").cfg.onChange(false);
    expect(called).toHaveLength(1);
  });
});
