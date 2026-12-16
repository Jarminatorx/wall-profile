// The module's init: settings, the one wrapper (WRAPPER, calls through), the API, the ready warning.
import { mods, ok, done, settings } from "./stubs.mjs";
const hooks = {}; globalThis.Hooks = { on: (n, f) => (hooks[n] ??= []).push(f), once: (n, f) => (hooks[n] ??= []).push(f) };
const registered = [], wrappers = [], warned = [];
game.settings.register = (id, key, cfg) => registered.push({ id, key, cfg });
globalThis.libWrapper = { register: (id, target, fn, type, opts) => wrappers.push({ id, target, fn, type, opts }) };
globalThis.ui = { notifications: { warn: m => warned.push(m) } };
const origWarn = console.warn; console.warn = () => {};
mods.set("tokenvisibility", { active: false });
globalThis.foundry.applications = { sheets: { WallConfig: class { _createPreview() {} } } };
await import("../enhanced-wall-height.js");
hooks.init.forEach(f => f());
const enabled = registered.find(r => r.key === "enabled");
ok(enabled?.cfg.scope === "world" && enabled.cfg.default === true && enabled.cfg.type === Boolean, "world setting 'enabled', on by default");
ok(registered.find(r => r.key === "liveWallPoints")?.cfg.scope === "client" && registered.find(r => r.key === "liveWallPoints").cfg.default === true, "client setting liveWallPoints, on by default");
ok(typeof hooks.renderWallConfig?.[0] === "function" && registered.find(r => r.key === "applyImmediately")?.cfg.default === true, "applyImmediately setting and renderWallConfig hook");
ok(typeof hooks.renderSettingsConfig?.[0] === "function", "Game Settings rows through the panel kit");
ok(typeof hooks.refreshWall?.[0] === "function", "refreshWall hook for the window copy's label");
ok(registered.find(r => r.key === "debug")?.cfg.scope === "client", "client debug setting");
ok(registered.every(r => r.cfg.config === false || r.cfg.name.startsWith("ENHANCEDWALLHEIGHT.")), "setting names from lang/en.json");
const targets = wrappers.map(w => w.target).join();
ok(targets === "foundry.applications.sheets.WallConfig.prototype._createPreview,foundry.canvas.geometry.ClockwiseSweepPolygon.prototype._identifyEdges,foundry.canvas.groups.CanvasVisibility.prototype.refreshVisibility,foundry.canvas.perception.DetectionMode.prototype._testLOS", `WRAPPERs on _identifyEdges, refreshVisibility, WallConfig#_createPreview, _testLOS (${targets})`);
ok(wrappers.every(w => w.id === "enhanced-wall-height" && (w.type === "WRAPPER" || (w.type === "MIXED" && w.target.endsWith("_createPreview")))), "WRAPPERs (they always call through); MIXED only on the wall window's preview");
const api = mods.get("enhanced-wall-height").api;
ok(typeof api?.pushFactor === "function" && api.pushFactor(16, 0, 10) === 16 / 6 && typeof api.seeUnder === "function", "API on the module");
ok(typeof api?.floorAt === "function" && api.floorAt({ level: { elevation: { base: 7 } } }) === 7, "floorAt on the API");
ok(typeof api?.leanPoint === "function", "leanPoint on the API");
ok(typeof api?.leanFade === "function" && typeof api?.leanSettings === "function", "leanFade and leanSettings on the API");
hooks.ready.forEach(f => f());
ok(warned.length === 1 && warned[0] === "ENHANCEDWALLHEIGHT.Warnings.WallHeightRedundant", "Wall Height active: the GM is told to disable it");
ok(!registered.some(r => r.key === "wallLabels") && !wrappers.some(w => w.target.endsWith("_testEdgeInclusion")), "Wall Height active: no built-in heights");
// With Alternative Token Visibility active, token visibility is left to it.
wrappers.length = 0; mods.get("tokenvisibility").active = true;
hooks.init.forEach(f => f());
ok(!wrappers.some(w => w.target.endsWith("_testLOS")) && wrappers.some(w => w.target.endsWith("refreshVisibility")), "ATV active: no _testLOS wrapper, strips still drawn");
const lang = JSON.parse((await import("node:fs")).readFileSync(new URL("../lang/en.json", import.meta.url)));
for (const key of ["Settings.Enabled.Name", "Settings.Enabled.Hint", "Settings.Debug.Name", "Settings.Debug.Hint", "Settings.LiveWallPoints.Name", "Settings.LeanRange.Name", "Settings.EyeFromDepth.Name", "Settings.Lean.Name", "Settings.LeanInset.Name", "Settings.ScrollHeights.Name", "Settings.ScrollHeights.Hint", "Settings.Outlines.All", "Settings.ApplyImmediately.Name", "Settings.ApplyImmediately.Hint", "Settings.LiveWallPoints.Hint", "Warnings.NoLibWrapper", "Warnings.WallHeightRedundant", "Warnings.NoHeights", "Heights.WallTop", "Heights.TokenHeightHint", "Settings.WallLabels.Name", "Settings.TokenHeightMultiplier.Hint", "Settings.AdvancedLighting.Name"])
  ok(key.split(".").reduce((o, k) => o?.[k], lang.ENHANCEDWALLHEIGHT), `lang has ${key}`);
// Without Wall Height: heights built in, its settings and the line-of-sight filter registered, no notice.
{
  mods.get("wall-height").active = false;
  mods.get("tokenvisibility").active = false;
  registered.length = 0; wrappers.length = 0; warned.length = 0;
  hooks.init.forEach(f => f());
  const keys = registered.map(r => r.key);
  ok(["wallLabels", "autoTokenHeight", "defaultTokenHeight", "tokenHeightMultiplier", "advancedLighting", "heightsImported"].every(k => keys.includes(k)), "height settings registered");
  ok(registered.every(r => r.cfg.config === false || r.cfg.name.startsWith("ENHANCEDWALLHEIGHT.")), "height setting names from lang/en.json");
  ok(wrappers.some(w => w.target.endsWith("_testEdgeInclusion")) && globalThis.WallHeight?.provider === "enhanced-wall-height", "built-in heights installed");
  ok(mods.get("enhanced-wall-height").api.heightsProvider() === "enhanced-wall-height", "api.heightsProvider()");
  ok(typeof hooks.renderWallConfig?.length === "number" && hooks.renderSceneConfig?.length === 1, "height fields hooked into the windows");
  game.settings.storage = new Map([["world", { getSetting: () => undefined }]]);
  game.settings.set = async () => {};
  hooks.ready.forEach(f => f());
  ok(warned.length === 0, "no dependency notice");
  mods.get("wall-height").active = true;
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
done();
