// The module's init: settings, the wrappers, the API.
import { describe, it, expect, beforeAll } from "vitest";
import { mods, settings, Token } from "./stubs.mjs";
const hooks = {}; globalThis.Hooks = { on: (n, f) => (hooks[n] ??= []).push(f), once: (n, f) => (hooks[n] ??= []).push(f), callAll() {} };
const registered = [], wrappers = [], warned = [];
game.settings.register = (id, key, cfg) => registered.push({ id, key, cfg });
globalThis.libWrapper = { register: (id, target, fn, type, opts) => wrappers.push({ id, target, fn, type, opts }) };
canvas.perception = { update() {} };
globalThis.ui = { notifications: { warn: m => warned.push(m) } };
const origWarn = console.warn; console.warn = () => {};
mods.set("tokenvisibility", { active: false });
globalThis.foundry.applications.sheets.WallConfig = class { _createPreview() {} };
await import("../../scripts/wall-profile.js");
const atImport = Object.entries(hooks).map(([name, fns]) => [name, fns.slice()]);
// Foundry calls init once: a second run here starts from the hooks the import left.
const init = () => {
  for (const name of Object.keys(hooks)) delete hooks[name];
  for (const [name, fns] of atImport) hooks[name] = fns.slice();
  hooks.init.forEach(f => f());
};
init();
const firstInit = registered.slice();
const keys = firstInit.map(r => r.key);
const lang = JSON.parse((await import("node:fs")).readFileSync(new URL("../../lang/en.json", import.meta.url)));
const inLang = key => key.split(".").slice(1).reduce((o, k) => o?.[k], lang.WALLPROFILE) !== undefined;

describe("settings and hooks", () => {
  it("world setting 'enabled', on by default", () => {
    const enabled = registered.find(r => r.key === "enabled");
    expect(enabled?.cfg.scope).toBe("world");
    expect(enabled.cfg.default).toBe(true);
    expect(enabled.cfg.type).toBe(Boolean);
  });
  it("client setting liveWallPoints, on by default", () => {
    const live = registered.find(r => r.key === "liveWallPoints");
    expect(live?.cfg.scope).toBe("client");
    expect(live.cfg.default).toBe(true);
  });
  it("applyImmediately setting and renderWallConfig hook", () => {
    expect(hooks.renderWallConfig?.[0]).toBeTypeOf("function");
    expect(registered.find(r => r.key === "applyImmediately")?.cfg.default).toBe(true);
  });
  it("refreshWall hook for the window copy's label", () => {
    expect(hooks.refreshWall?.[0]).toBeTypeOf("function");
  });
  it("client debug setting", () => {
    expect(registered.find(r => r.key === "debug")?.cfg.scope).toBe("client");
  });
  it("setting names from lang/en.json", () => {
    for (const r of registered) expect(r.cfg.config === false || r.cfg.name.startsWith("WALLPROFILE.")).toBe(true);
  });
});

describe("wrappers", () => {
  const targets = () => wrappers.map(w => w.target);
  for (const t of ["WallConfig.prototype._createPreview", "ClockwiseSweepPolygon.prototype._identifyEdges", "CanvasVisibility.prototype.refreshVisibility", "DetectionMode.prototype._testLOS", "ClockwiseSweepPolygon.prototype._testEdgeInclusion"])
    it(`wraps ${t}`, () => {
      expect(targets().some(x => x.endsWith(t))).toBe(true);
    });
  it("WRAPPERs (they always call through); MIXED only on the wall window's preview and door meshes", () => {
    for (const w of wrappers) {
      expect(w.id).toBe("wall-profile");
      expect(w.type === "WRAPPER" || (w.type === "MIXED" && /_createPreview|DoorMesh/.test(w.target))).toBe(true);
    }
  });
});

describe("the API", () => {
  const api = mods.get("wall-profile").api;
  it("API on the module", () => {
    expect(api?.pushFactor).toBeTypeOf("function");
    expect(api.pushFactor(16, 0, 10)).toBe(16 / 6);
    expect(api.debug.seeUnder).toBeTypeOf("function");
  });
  it("registerEdge and unregisterEdge reach the registry; a canvas teardown empties it", async () => {
    const R = await import("../../scripts/height-model/registry.js");
    api.registerEdge("leaf", { top: 8, role: "piece" });
    api.registerEdge("copy", { top: 8, role: "light" });
    api.unregisterEdge("copy");
    expect(R.registeredEdge("leaf")?.top).toBe(8);
    expect(R.registeredEdge("copy")).toBeNull();
    hooks.canvasTearDown.forEach(f => f());
    expect(R.registeredEdge("leaf")).toBeNull();
  });
  it("diagnostics under api.debug alone", () => {
    expect(Object.keys(api.debug).sort()).toEqual(["measureStrips", "seeUnder", "setBypass", "sourceInfo", "sweepEye", "tokenHidden"]);
    for (const name of Object.keys(api.debug)) expect(api[name]).toBeUndefined();
  });
  it("floorAt on the API", () => {
    expect(api?.floorAt).toBeTypeOf("function");
    expect(api.floorAt({ level: { elevation: { base: 7 } } })).toBe(7);
  });
  it("leanPoint on the API", () => {
    expect(api?.leanPoint).toBeTypeOf("function");
  });
  it("leanFade and leanSettings on the API", () => {
    expect(api?.leanFade).toBeTypeOf("function");
    expect(api?.leanSettings).toBeTypeOf("function");
  });
  const w = { document: { id: "w1", flags: { "wall-profile": { bottom: 2, top: null } } } };
  it("getWallBounds: null top is no limit", () => {
    expect(api.getWallBounds(w).bottom).toBe(2);
    expect(api.getWallBounds(w).top).toBe(Infinity);
  });
  it("wallBoundsUpdate: Infinity saved as null", () => {
    const update = api.wallBoundsUpdate(1, Infinity);
    expect(update["flags.wall-profile.bottom"]).toBe(1);
    expect(update["flags.wall-profile.top"]).toBeNull();
  });
  it("setWallBounds: one update for the walls given", async () => {
    const updates = [];
    canvas.scene.updateEmbeddedDocuments = async (type, u) => updates.push([type, u]);
    await api.setWallBounds(0, 10, [w]);
    expect(updates[0]?.[0]).toBe("Wall");
    expect(updates[0][1][0]._id).toBe("w1");
    expect(updates[0][1][0]["flags.wall-profile.top"]).toBe(10);
  });
  it("eye and sourceBounds for a token", () => {
    const tok = { document: { documentName: "Token", elevation: 5, flags: { "wall-profile": { tokenHeight: 6 } } } };
    expect(api.eye(tok)).toBe(11);
    expect(api.sourceBounds(tok).bottom).toBe(5);
    expect(api.sourceBounds(tok).top).toBe(11);
  });
  it("tokenHeightUpdate: 0 is automatic", () => {
    expect(api.tokenHeightUpdate(4)["flags.wall-profile.tokenHeight"]).toBe(4);
    expect(api.tokenHeightUpdate(0)["flags.wall-profile.tokenHeight"]).toBeNull();
  });
  it("sweepSpan: null for a sweep with no source object", () => {
    expect(api.sweepSpan({})).toBeNull();
  });
  it("sweepSpan: worked out from the source when the sweep recorded none", () => {
    const token = new Token(11, 5);
    expect(api.sweepSpan({ config: { type: "sight", source: { object: token } } })).toEqual({ b: 11, t: 11 });
    expect(api.sweepSpan({ config: { type: "move", source: { object: token } } })).toEqual({ b: 5, t: 11 });
    expect(api.sweepSpan({ origin: { object: token }, config: { type: "sight" } })).toEqual({ b: 11, t: 11 });
  });
  it("sweepSpan: the recorded span wins, handed out as a copy", async () => {
    const { recordSpan } = await import("../../scripts/height-model/sweeps.js");
    const poly = { config: { type: "sight", source: { object: new Token(11, 5) } } };
    recordSpan(poly, { b: 3, t: 4 });
    api.sweepSpan(poly).b = 99;
    expect(api.sweepSpan(poly)).toEqual({ b: 3, t: 4 });
  });
  it("heightsChanged: an update that sets or removes a height, in either form", () => {
    expect(api.heightsChanged({ flags: { "wall-profile": { top: 4 } } })).toBe(true);
    expect(api.heightsChanged({ "flags.wall-profile.bottom": null })).toBe(true);
    expect(api.heightsChanged({ flags: { "-=wall-profile": null } })).toBe(true);
    expect(api.heightsChanged({ c: [0, 0, 1, 1], flags: { "slow-doors": {} } })).toBe(false);
  });
  it("wallConfigSection: the fieldset around Wall top, or null before it is added", () => {
    const fieldset = {};
    const root = { querySelector: sel => (sel === '[name="flags.wall-profile.top"]' ? { closest: tag => (tag === "fieldset" ? fieldset : null) } : null) };
    expect(api.wallConfigSection(root)).toBe(fieldset);
    expect(api.wallConfigSection({ querySelector: () => null })).toBeNull();
  });
  it("heightsApply follows the scene's Advanced Vision", () => {
    expect(api.heightsApply({ flags: { "wall-profile": { advancedVision: false } } })).toBe(false);
    expect(api.heightsApply({ flags: {} })).toBe(true);
  });
});

const langCheck = cfg => {
  expect(inLang(cfg.name)).toBe(true);
  expect(inLang(cfg.hint)).toBe(true);
  for (const c of Object.values(cfg.choices ?? {})) expect(inLang(c)).toBe(true);
};

describe("init again with Alternative Token Visibility active", () => {
  let again;
  beforeAll(() => {
    wrappers.length = 0; mods.get("tokenvisibility").active = true;
    const n = registered.length;
    init();
    again = registered.slice(n);
  });
  it("ATV active: no _testLOS wrapper, strips still drawn", () => {
    expect(wrappers.some(w => w.target.endsWith("_testLOS"))).toBe(false);
    expect(wrappers.some(w => w.target.endsWith("refreshVisibility"))).toBe(true);
  });
  for (const key of keys)
    it(`lang has ${key}'s name, hint and choices`, () => langCheck(again.find(r => r.key === key).cfg));
});

describe("lang keys", () => {
  for (const key of keys)
    it(`lang has ${key}'s name, hint and choices`, () => langCheck(firstInit.find(r => r.key === key).cfg));
  for (const key of ["Heights.WallTop", "Heights.TokenHeightHint", "Heights.RangeTop", "Heights.AdvancedVision"])
    it(`lang has ${key}`, () => {
      expect(inLang(`WALLPROFILE.${key}`)).toBe(true);
    });
});

describe("Heights: their settings, the line-of-sight filter and the window fields", () => {
  beforeAll(() => {
    mods.get("tokenvisibility").active = false;
    registered.length = 0; wrappers.length = 0; warned.length = 0;
    init();
  });
  it("height settings registered", () => {
    const keys = registered.map(r => r.key);
    for (const k of ["wallLabels", "autoTokenHeight", "defaultTokenHeight", "tokenHeightMultiplier", "advancedLighting"]) expect(keys).toContain(k);
  });
  it("height setting names from lang/en.json", () => {
    for (const r of registered) expect(r.cfg.config === false || r.cfg.name.startsWith("WALLPROFILE.")).toBe(true);
  });
  it("no globalThis.WallHeight", () => {
    expect("WallHeight" in globalThis).toBe(false);
  });
  it("no dependency notice", () => {
    expect(hooks.ready?.length).toBeFalsy();
  });
  it("height fields hooked into the windows", () => {
    expect(hooks.renderWallConfig?.length).toBeTypeOf("number");
    expect(hooks.renderSceneConfig?.length).toBe(1);
  });
});

describe("the settings cache: kept while running, cleared by any setting's onChange", () => {
  let C;
  beforeAll(async () => {
    console.warn = origWarn;
    C = await import("../../scripts/host/settings.js");
  });
  it("setting read", () => {
    settings.lean = true;
    expect(C.setting("lean")).toBe(true);
  });
  it("kept while running (no settings store read)", () => {
    settings.lean = false;
    expect(C.setting("lean")).toBe(true);
  });
  it("a setting's onChange clears it", () => {
    const ready = canvas.ready; canvas.ready = false;
    try {
      registered.find(r => r.key === "lean").cfg.onChange?.(false);
      canvas.ready = ready;
      expect(C.setting("lean")).toBe(false);
    } finally {
      canvas.ready = ready;
      delete settings.lean;
    }
  });
});

describe("the Foundry surface checked at init", () => {
  it("names each object the module reads unguarded that this Foundry lacks", async () => {
    const { missingSurface } = await import("../../scripts/host/surface.js");
    const had = globalThis.ClipperLib;
    globalThis.ClipperLib = {};
    try {
      expect(missingSurface()).not.toContain("ClipperLib");
      delete globalThis.ClipperLib;
      expect(missingSurface()).toContain("ClipperLib");
    } finally {
      globalThis.ClipperLib = had;
    }
  });
});

describe("errorOnce: a failure reported once per key, debug or not", () => {
  it("errorOnce: once per key, with the error", async () => {
    const C = await import("../../scripts/host/log.js");
    const errors = [], error = console.error;
    console.error = (...a) => errors.push(a);
    const err = new Error("x");
    try {
      C.errorOnce("k", "a failed", err); C.errorOnce("k", "a failed", err); C.errorOnce("other", "b failed", err);
    } finally {
      console.error = error;
    }
    expect(errors).toHaveLength(2);
    expect(errors[0][0]).toBe("wall-profile | a failed");
    expect(errors[0][1]).toBe(err);
  });
});
