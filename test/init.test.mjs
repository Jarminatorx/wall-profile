// The module's init: settings, the wrappers, the API.
import { mods, ok, done, settings } from "./stubs.mjs";
const hooks = {}; globalThis.Hooks = { on: (n, f) => (hooks[n] ??= []).push(f), once: (n, f) => (hooks[n] ??= []).push(f) };
const registered = [], wrappers = [], warned = [];
game.settings.register = (id, key, cfg) => registered.push({ id, key, cfg });
globalThis.libWrapper = { register: (id, target, fn, type, opts) => wrappers.push({ id, target, fn, type, opts }) };
globalThis.ui = { notifications: { warn: m => warned.push(m) } };
const origWarn = console.warn; console.warn = () => {};
mods.set("tokenvisibility", { active: false });
globalThis.foundry.applications.sheets.WallConfig = class { _createPreview() {} };
await import("../wall-profile.js");
hooks.init.forEach(f => f());
const enabled = registered.find(r => r.key === "enabled");
ok(enabled?.cfg.scope === "world" && enabled.cfg.default === true && enabled.cfg.type === Boolean, "world setting 'enabled', on by default");
ok(registered.find(r => r.key === "liveWallPoints")?.cfg.scope === "client" && registered.find(r => r.key === "liveWallPoints").cfg.default === true, "client setting liveWallPoints, on by default");
ok(typeof hooks.renderWallConfig?.[0] === "function" && registered.find(r => r.key === "applyImmediately")?.cfg.default === true, "applyImmediately setting and renderWallConfig hook");
ok(typeof hooks.refreshWall?.[0] === "function", "refreshWall hook for the window copy's label");
ok(registered.find(r => r.key === "debug")?.cfg.scope === "client", "client debug setting");
ok(registered.every(r => r.cfg.config === false || r.cfg.name.startsWith("WALLPROFILE.")), "setting names from lang/en.json");
const targets = wrappers.map(w => w.target);
for (const t of ["WallConfig.prototype._createPreview", "ClockwiseSweepPolygon.prototype._identifyEdges", "CanvasVisibility.prototype.refreshVisibility", "DetectionMode.prototype._testLOS", "ClockwiseSweepPolygon.prototype._testEdgeInclusion"])
  ok(targets.some(x => x.endsWith(t)), `wraps ${t}`);
ok(wrappers.every(w => w.id === "wall-profile" && (w.type === "WRAPPER" || (w.type === "MIXED" && /_createPreview|DoorMesh/.test(w.target)))), "WRAPPERs (they always call through); MIXED only on the wall window's preview and door meshes");
const api = mods.get("wall-profile").api;
ok(typeof api?.pushFactor === "function" && api.pushFactor(16, 0, 10) === 16 / 6 && typeof api.seeUnder === "function", "API on the module");
ok(typeof api?.floorAt === "function" && api.floorAt({ level: { elevation: { base: 7 } } }) === 7, "floorAt on the API");
ok(typeof api?.leanPoint === "function", "leanPoint on the API");
ok(typeof api?.leanFade === "function" && typeof api?.leanSettings === "function", "leanFade and leanSettings on the API");
{
  const w = { document: { id: "w1", flags: { "wall-profile": { bottom: 2, top: null } } } };
  ok(api.getWallBounds(w).bottom === 2 && api.getWallBounds(w).top === Infinity, "getWallBounds: null top is no limit");
  const update = api.wallBoundsUpdate(1, Infinity);
  ok(update["flags.wall-profile.bottom"] === 1 && update["flags.wall-profile.top"] === null, "wallBoundsUpdate: Infinity saved as null");
  const updates = [];
  canvas.scene.updateEmbeddedDocuments = async (type, u) => updates.push([type, u]);
  await api.setWallBounds(0, 10, [w]);
  ok(updates[0]?.[0] === "Wall" && updates[0][1][0]._id === "w1" && updates[0][1][0]["flags.wall-profile.top"] === 10, "setWallBounds: one update for the walls given");
  const tok = { document: { documentName: "Token", elevation: 5, flags: { "wall-profile": { tokenHeight: 6 } } } };
  ok(api.eye(tok) === 11 && api.sourceBounds(tok).bottom === 5 && api.sourceBounds(tok).top === 11, "eye and sourceBounds for a token");
  ok(api.tokenHeightUpdate(4)["flags.wall-profile.tokenHeight"] === 4 && api.tokenHeightUpdate(0)["flags.wall-profile.tokenHeight"] === null, "tokenHeightUpdate: 0 is automatic");
  ok(api.sweepSpan({}) === null, "sweepSpan: null before a sweep is initialised");
  ok(api.heightsApply({ flags: { "wall-profile": { advancedVision: false } } }) === false && api.heightsApply({ flags: {} }) === true, "heightsApply follows the scene's Advanced Vision");
}
// With Alternative Token Visibility active, token visibility is left to it.
wrappers.length = 0; mods.get("tokenvisibility").active = true;
hooks.init.forEach(f => f());
ok(!wrappers.some(w => w.target.endsWith("_testLOS")) && wrappers.some(w => w.target.endsWith("refreshVisibility")), "ATV active: no _testLOS wrapper, strips still drawn");
const lang = JSON.parse((await import("node:fs")).readFileSync(new URL("../lang/en.json", import.meta.url)));
const inLang = key => key.split(".").slice(1).reduce((o, k) => o?.[k], lang.WALLPROFILE) !== undefined;
for (const { key, cfg } of registered) {
  ok(inLang(cfg.name) && inLang(cfg.hint) && Object.values(cfg.choices ?? {}).every(inLang), `lang has ${key}'s name, hint and choices`);
}
for (const key of ["Heights.WallTop", "Heights.TokenHeightHint", "Heights.RangeTop", "Heights.AdvancedVision"]) ok(inLang(`WALLPROFILE.${key}`), `lang has ${key}`);
// Heights: their settings, the line-of-sight filter and the window fields.
{
  mods.get("tokenvisibility").active = false;
  registered.length = 0; wrappers.length = 0; warned.length = 0;
  hooks.init.forEach(f => f());
  const keys = registered.map(r => r.key);
  ok(["wallLabels", "autoTokenHeight", "defaultTokenHeight", "tokenHeightMultiplier", "advancedLighting"].every(k => keys.includes(k)), "height settings registered");
  ok(registered.every(r => r.cfg.config === false || r.cfg.name.startsWith("WALLPROFILE.")), "height setting names from lang/en.json");
  ok(!("WallHeight" in globalThis), "no globalThis.WallHeight");
  ok(!hooks.ready?.length, "no dependency notice");
  ok(typeof hooks.renderWallConfig?.length === "number" && hooks.renderSceneConfig?.length === 1, "height fields hooked into the windows");
}
console.warn = origWarn;
// The settings cache: kept while running, cleared by any setting's onChange
{
  const C = await import("../const.js");
  settings.lean = true;
  ok(C.setting("lean") === true, "setting read");
  settings.lean = false;
  ok(C.setting("lean") === true, "kept while running (no settings store read)");
  const ready = canvas.ready; canvas.ready = false;
  registered.find(r => r.key === "lean").cfg.onChange?.(false);
  canvas.ready = ready;
  ok(C.setting("lean") === false, "a setting's onChange clears it");
  delete settings.lean;
}
// errorOnce: a failure reported once per key, debug or not
{
  const C = await import("../const.js");
  const errors = [], error = console.error;
  console.error = (...a) => errors.push(a);
  const err = new Error("x");
  C.errorOnce("k", "a failed", err); C.errorOnce("k", "a failed", err); C.errorOnce("other", "b failed", err);
  console.error = error;
  ok(errors.length === 2 && errors[0][0] === "wall-profile | a failed" && errors[0][1] === err, "errorOnce: once per key, with the error");
}
done();
