// The heights in Foundry's line of sight (sight-wrappers.js).
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { mods, settings } from "./stubs.mjs";
mods.set("levelsautocover", { active: false });

const hooks = {}; globalThis.Hooks = { on: (n, f) => (hooks[n] ??= []).push(f), once: (n, f) => (hooks[n] ??= []).push(f), callAll() {} };
const wrappers = [];
globalThis.libWrapper = { register: (id, target, fn, type, opts) => wrappers.push({ id, target, fn, type, opts }) };
class TokenPlaceable {}
class AmbientLight {}
class AmbientSound {}
Object.assign(globalThis.foundry.canvas.placeables, { Token: TokenPlaceable, AmbientLight, AmbientSound });
const perception = [];
Object.assign(globalThis.canvas, { scene: { flags: {}, dimensions: { distance: 5 } }, perception: { update: o => perception.push(o) }, tokens: { controlled: [], placeables: [] } });

const H = { ...await import("../../scripts/vision/sight-wrappers.js"), ...await import("../../scripts/height-model/eye.js"), ...await import("../../scripts/height-model/sweeps.js"), ...await import("../../scripts/height-model/viewer.js") };
const L = await import("../../scripts/ui/wall-label.js");
const { install } = await import("../../scripts/host/parts.js");

const doc = f => ({ flags: { "wall-profile": f } });
const edge = (bottom, top) => ({ object: { document: doc({ bottom, top }) } });
const sweep = span => { const poly = {}; if (span) H.recordSpan(poly, span); return poly; };
const yes = () => true;
const tokenDoc = (extra = {}) => ({ elevation: 10, width: 1, height: 1, texture: { scaleX: 1, scaleY: 1 }, flags: {}, ...extra });
const placed = d => Object.assign(Object.create(TokenPlaceable.prototype), { document: d });
const init = (object, type) => { const poly = {}; H.sweepInitialize.call(poly, () => {}, { x: 0, y: 0 }, { type, source: { object } }); return H.recordedSpan(poly); };
const t = placed(tokenDoc());
const light = Object.assign(Object.create(AmbientLight.prototype), { document: { elevation: 4, flags: { "wall-profile": { rangeTop: 9 } } } });
const meshes = [{ visible: true }];
const door = (bottom, top) => ({ wall: { document: doc({ bottom, top }), doorMeshes: meshes } });
const mover = placed(tokenDoc());
const mesh = b => ({ object: { document: doc({ bottom: b }) } });
const toward = deg => [Math.cos(deg * Math.PI / 180), Math.sin(deg * Math.PI / 180)];
const refreshed = [];
let before;
let data;

beforeAll(() => install(H.heights));

describe("installation", () => {
  for (const target of ["ClockwiseSweepPolygon.prototype._testEdgeInclusion", "ClockwiseSweepPolygon.prototype.initialize", "Token.prototype._getVisionSourceData", "Token.prototype._getLightSourceData", "Token.objectClass.prototype._onUpdate", "DoorControl.prototype.isVisible", "DoorMesh.prototype.elevation", "DoorMesh.prototype.sort", "Wall.prototype.refresh"])
    it(`wraps ${target}`, () => {
      expect(wrappers.map(w => w.target).some(x => x.endsWith(target))).toBe(true);
    });
  it("registered under this module's id", () => {
    expect(wrappers.every(w => w.id === "wall-profile")).toBe(true);
  });
  it("no globalThis.WallHeight, no Token#losHeight", () => {
    expect("WallHeight" in globalThis).toBe(false);
    expect("losHeight" in TokenPlaceable.prototype).toBe(false);
  });
  it("hooks for wall and token changes", () => {
    expect(hooks.updateWall?.[0]).toBeTypeOf("function");
    expect(hooks.controlToken?.[0]).toBeTypeOf("function");
  });
});

describe("line of sight: a wall blocks a sweep whose span lies within its band", () => {
  it("eye within the band: blocked", () => {
    expect(H.testEdgeInclusion.call(sweep({ b: 6, t: 6 }), yes, edge(0, 10))).toBe(true);
  });
  it("eye above the top: sees over", () => {
    expect(H.testEdgeInclusion.call(sweep({ b: 12, t: 12 }), yes, edge(0, 10))).toBe(false);
  });
  it("movement span taller than the wall: passes", () => {
    expect(H.testEdgeInclusion.call(sweep({ b: 0, t: 12 }), yes, edge(0, 10))).toBe(false);
  });
  it("core excluded it: stays excluded", () => {
    expect(H.testEdgeInclusion.call(sweep({ b: 6, t: 6 }), () => false, edge(0, 10))).toBe(false);
  });
  it("no span: core's answer", () => {
    expect(H.testEdgeInclusion.call(sweep(null), yes, edge(0, 10))).toBe(true);
  });
  it("a span that is no number: core's answer", () => {
    expect(H.testEdgeInclusion.call(sweep({ b: NaN, t: NaN }), yes, edge(0, 10))).toBe(true);
  });
  it("Advanced Vision off: core's answer", () => {
    canvas.scene.flags["wall-profile"] = { advancedVision: false };
    try {
      expect(H.testEdgeInclusion.call(sweep({ b: 12, t: 12 }), yes, edge(0, 10))).toBe(true);
    } finally {
      canvas.scene.flags["wall-profile"] = {};
    }
  });
});

describe("token eye height", () => {
  it("automatic: elevation + 0.89 × distance × size", () => {
    expect(H.eye({ document: tokenDoc() })).toBeNear(10 + 0.89 * 5);
  });
  it("size 2: twice as high", () => {
    expect(H.eye({ document: tokenDoc({ width: 2, height: 2 }) })).toBeNear(10 + 0.89 * 5 * 2);
  });
  it("own Token Height wins", () => {
    expect(H.eye({ document: tokenDoc({ flags: { "wall-profile": { tokenHeight: 3 } } }) })).toBe(13);
  });
  it("automatic off: Default Token Height (6)", () => {
    settings.autoTokenHeight = false;
    try {
      expect(H.eye({ document: tokenDoc() })).toBe(16);
    } finally {
      delete settings.autoTokenHeight;
    }
  });
  it("Default Token Height from settings", () => {
    settings.autoTokenHeight = false;
    settings.defaultTokenHeight = 8;
    try {
      expect(H.eye({ document: tokenDoc() })).toBe(18);
    } finally {
      delete settings.autoTokenHeight; delete settings.defaultTokenHeight;
    }
  });
  it("ducking with Levels Auto Cover: a third", () => {
    mods.get("levelsautocover").active = true;
    try {
      expect(H.eye({ document: tokenDoc({ flags: { levelsautocover: { ducking: true } } }) })).toBeNear(10 + 0.89 * 5 / 3);
    } finally {
      mods.get("levelsautocover").active = false;
    }
  });
  it("a token's bounds: feet to eye", () => {
    const tokDoc = { documentName: "Token", ...tokenDoc() };
    expect(H.sourceBounds(tokDoc).bottom).toBe(10);
    expect(H.sourceBounds(tokDoc).top).toBeNear(10 + 0.89 * 5);
  });
  it("a light's bounds: its range top", () => {
    expect(H.sourceBounds({ elevation: 4, flags: { "wall-profile": { rangeTop: 9 } } }).top).toBe(9);
  });
  it("no range top: its elevation", () => {
    expect(H.sourceBounds({ elevation: 4, flags: {} }).top).toBe(4);
  });
});

describe("sweep spans", () => {
  it("token sight: b = t = eye", () => {
    expect(init(t, "sight").b).toBeNear(H.eye(t));
    expect(init(t, "sight").t).toBeNear(H.eye(t));
  });
  it("token movement: feet to eye", () => {
    expect(init(t, "move").b).toBe(10);
    expect(init(t, "move").t).toBeNear(H.eye(t));
  });
  it("light: its own range", () => {
    expect(init(light, "light").b).toBe(4);
    expect(init(light, "light").t).toBe(9);
  });
});

describe("doors follow the controlled token's eye", () => {
  beforeAll(() => {
    canvas.tokens.controlled = [placed(tokenDoc({ elevation: 20, sight: { enabled: true } }))];
    H.updateCurrentTokenElevation();
  });
  afterAll(() => {
    canvas.tokens.controlled = [];
    H.updateCurrentTokenElevation();
  });
  it("controlled token's eye tracked", () => {
    expect(H.currentTokenElevation()).toBeNear(20 + 0.89 * 5);
  });
  it("perception updated when it changes", () => {
    expect(perception.length).toBeGreaterThan(0);
  });
  it("a light keeps its own range beside a controlled token", () => {
    expect(init(light, "light").b).toBe(4);
    expect(init(light, "light").t).toBe(9);
  });
  it("door below the eye: hidden with its mesh", () => {
    expect(H.doorVisible.call(door(0, 10), yes)).toBe(false);
    expect(meshes[0].visible).toBe(false);
  });
  it("door around the eye: shown", () => {
    expect(H.doorVisible.call(door(20, 30), yes)).toBe(true);
    expect(meshes[0].visible).toBe(true);
  });
  it("control out of sight: mesh left to core", () => {
    expect(H.doorVisible.call(door(20, 30), () => false)).toBe(false);
    expect(meshes[0].visible).toBe(true);
  });
  it("GM with nothing controlled: every door", () => {
    canvas.tokens.controlled = [];
    H.updateCurrentTokenElevation();
    expect(H.currentTokenElevation()).toBeNull();
    expect(H.doorVisible.call(door(0, 10), yes)).toBe(true);
  });
});

describe("a token that slides to a new elevation", () => {
  it("the viewer's eye is read again when the slide ends", async () => {
    let arrive;
    const slider = placed(tokenDoc({ elevation: 0, sight: { enabled: true } }));
    slider.movementAnimationPromise = new Promise(resolve => { arrive = resolve; });
    slider.document.object = slider;
    canvas.tokens.controlled = [slider];
    try {
      H.updateCurrentTokenElevation();
      const moved = hooks.moveToken[0](slider.document);
      expect(H.currentTokenElevation()).toBeNear(0.89 * 5);
      slider.document.elevation = 20;
      arrive();
      await moved;
      expect(H.currentTokenElevation()).toBeNear(20 + 0.89 * 5);
    } finally {
      canvas.tokens.controlled = [];
      H.updateCurrentTokenElevation();
    }
  });
});

describe("a token update that moves its eye redraws the sources", () => {
  it("a token never updated before, standing up: redrawn the first time too", () => {
    const croucher = placed(tokenDoc({ flags: { "wall-profile": { tokenHeight: 1 } } }));
    const count = perception.length;
    croucher.document.flags["wall-profile"] = {};
    H.tokenOnUpdate.call(croucher, () => {});
    expect(perception.length).toBe(count + 1);
  });
  it("same eye: nothing redrawn", () => {
    H.tokenOnUpdate.call(mover, () => {});
    before = perception.length;
    H.tokenOnUpdate.call(mover, () => {});
    expect(perception.length).toBe(before);
  });
  it("Token Height changed: sources redrawn", () => {
    mover.document.flags["wall-profile"] = { tokenHeight: 2 };
    H.tokenOnUpdate.call(mover, () => {});
    expect(perception.length).toBe(before + 1);
  });
  it("vision and light source data at the eye", () => {
    data = H.sourceDataAtEye.call(mover, () => ({ elevation: 10 }));
    expect(data.elevation).toBe(12);
  });
});

describe("a height change rebuilds the lights it affects, each once", () => {
  const built = [];
  const lightWith = (name, flags = {}) => ({ document: { flags: { "wall-profile": flags } }, initializeLightSource() { built.push(name); } });
  const tokenLit = name => Object.assign(placed(tokenDoc({ sight: { enabled: true } })), { initializeLightSource() { built.push(name); } });
  const lamp = lightWith("lamp"), torch = lightWith("torch");
  const first = tokenLit("first"), second = tokenLit("second");
  const rebuilds = async change => {
    built.length = perception.length = 0;
    change();
    await new Promise(resolve => setTimeout(resolve, 40));
    return built.toSorted();
  };
  const select = token => { canvas.tokens.controlled = token ? [token] : []; H.updateCurrentTokenElevation(); };
  const real = {};

  beforeAll(async () => {
    Object.assign(real, { lighting: canvas.lighting, effects: canvas.effects, visibility: canvas.visibility });
    globalThis.foundry.canvas.placeables.regions ??= { RegionMesh: class {} };
    canvas.lighting = { placeables: [lamp, torch] };
    canvas.effects = { illumination: { darknessLevelMeshes: { children: [] }, invalidateDarknessLevelContainer() {} } };
    canvas.visibility = { vision: { light: { global: { meshes: { children: [] } } } } };
    canvas.tokens.placeables = [first, second];
    await rebuilds(() => select(null));
  });
  afterAll(() => {
    Object.assign(canvas, real);
    canvas.tokens.placeables = canvas.tokens.controlled = [];
    H.updateCurrentTokenElevation();
  });

  it("a token selected rebuilds none, and Foundry is asked for none", async () => {
    expect(await rebuilds(() => select(first))).toEqual([]);
    expect(perception).toHaveLength(1);
    expect(perception[0]).toMatchObject({ initializeVision: true, initializeSounds: true });
    expect(perception[0]).not.toHaveProperty("initializeLightSources");
  });
  it("a token's own height: that token's light", async () => {
    H.tokenOnUpdate.call(first, () => {});
    expect(await rebuilds(() => { first.document.elevation = 25; H.tokenOnUpdate.call(first, () => {}); })).toEqual(["first"]);
  });
  it("the scene's Advanced Vision switch: every light and token light", async () => {
    canvas.scene.flags["wall-profile"] = { advancedVision: false };
    expect(await rebuilds(() => H.updateCurrentTokenElevation())).toEqual(["first", "lamp", "second", "torch"]);
    canvas.scene.flags["wall-profile"] = {};
    await rebuilds(() => H.updateCurrentTokenElevation());
  });
  it("a light deleted while it waits is left alone", async () => {
    expect(await rebuilds(() => { H.refreshPerception("all"); lamp.destroyed = true; })).toEqual(["first", "second", "torch"]);
    delete lamp.destroyed;
  });
});

describe("door meshes sit at the wall's bottom", () => {
  it("door mesh raised to its bottom", () => {
    expect(H.doorMeshElevation.call(mesh(5), () => 0)).toBe(5.001);
    expect(H.doorMeshSort.call(mesh(5), () => 0)).toBe(Infinity);
  });
  it("no bottom: core's elevation", () => {
    expect(H.doorMeshElevation.call(mesh(null), () => 7)).toBe(7);
  });
});

describe("labels", () => {
  it("label text", () => {
    expect(L.labelText({ top: 10, bottom: -Infinity })).toBe("10 / -Inf");
    expect(L.labelText({ top: Infinity, bottom: 0 })).toBe("Inf / 0");
  });
  it("labels only on walls with a height", () => {
    expect(L.labelsShown({ top: 10, bottom: -Infinity })).toBeTruthy();
    expect(L.labelsShown({ top: Infinity, bottom: -Infinity })).toBeFalsy();
  });
  it("Show Wall Heights off", () => {
    settings.wallLabels = false;
    try {
      expect(L.labelsShown({ top: 10, bottom: 0 })).toBeFalsy();
    } finally {
      delete settings.wallLabels;
    }
  });
  it("label at -170°: turned upright to 10°", () => {
    expect(L.uprightAngle(0, 0, ...toward(-170))).toBeNear(10);
  });
  it("label at -100°: turned upright to 80°", () => {
    expect(L.uprightAngle(0, 0, ...toward(-100))).toBeNear(80);
  });
});

describe("labels redrawn when Show Wall Heights, the scene's Advanced Vision or a wall's heights change, on any layer", () => {
  it("Show Wall Heights toggled: walls refreshed", () => {
    canvas.walls = { placeables: [{ refresh: () => refreshed.push("wall") }] };
    H.refreshWalls();
    expect(refreshed).toHaveLength(1);
  });
  it("Advanced Vision toggled: walls refreshed", () => {
    hooks.updateScene.forEach(f => f(canvas.scene, { flags: { "wall-profile": { advancedVision: false } } }));
    expect(refreshed).toHaveLength(2);
  });
  it("other scene changes: no refresh", () => {
    hooks.updateScene.forEach(f => f(canvas.scene, { name: "Renamed" }));
    expect(refreshed).toHaveLength(2);
  });
  it("wall heights changed: that wall refreshed", () => {
    hooks.updateWall.forEach(f => f({ object: { refresh: () => refreshed.push("one") } }, { flags: { "wall-profile": {} } }));
    expect(refreshed.at(-1)).toBe("one");
  });
  it("dotted keys too", () => {
    hooks.updateWall.forEach(f => f({ object: { refresh: () => refreshed.push("dotted") } }, { "flags.wall-profile.bottom": 2 }));
    expect(refreshed.at(-1)).toBe("dotted");
  });
  it("other changes: no refresh", () => {
    hooks.updateWall.forEach(f => f({ object: { refresh: () => refreshed.push("door") } }, { door: 1 }));
    expect(refreshed.at(-1)).toBe("dotted");
  });
});

describe("a wall that moves takes its label along", () => {
  const labelled = text => ({ name: L.LABEL_NAME, text, position: { set(x, y) { this.x = x; this.y = y; } }, angle: 0 });
  it("to its new middle, turned with it, its text left alone", () => {
    const label = labelled("12 / 0");
    const moved = { line: { children: [label] }, coords: [100, 200, 100, 400], document: { flags: { "wall-profile": { bottom: 0, top: 10 } } } };
    hooks.refreshWall.forEach(f => f(moved));
    expect([label.position.x, label.position.y]).toEqual([100, 300]);
    expect(label.angle).toBe(90);
    expect(label.text).toBe("12 / 0");
  });
  it("a wall with no label, not drawn yet or already gone: nothing", () => {
    const label = labelled("10 / 0");
    for (const w of [{ line: { children: [] }, coords: [0, 0, 1, 1] }, {}, { line: { children: [label] }, destroyed: true, coords: [0, 0, 1, 1] }]) hooks.refreshWall.forEach(f => f(w));
    expect(label.position.x).toBeUndefined();
  });
});
