// The built-in heights (heights.js), against Wall Height 7.0.8's rules.
import { mods, settings, ok, near, done } from "./stubs.mjs";
mods.get("wall-height").active = false;
mods.set("levelsautocover", { active: false });
mods.set("levels", { active: false });

const hooks = {}; globalThis.Hooks = { on: (n, f) => (hooks[n] ??= []).push(f), once: (n, f) => (hooks[n] ??= []).push(f) };
const wrappers = [];
globalThis.libWrapper = { register: (id, target, fn, type, opts) => wrappers.push({ id, target, fn, type, opts }) };
class TokenPlaceable {}
class AmbientLight {}
class AmbientSound {}
Object.assign(globalThis.foundry.canvas.placeables, { Token: TokenPlaceable, AmbientLight, AmbientSound });
globalThis.foundry.documents = { TokenDocument: class {} };
const perception = [];
Object.assign(globalThis.canvas, { scene: { flags: {}, dimensions: { distance: 5 } }, perception: { update: o => perception.push(o) }, tokens: { controlled: [], placeables: [] } });
const saved = [];
game.settings.set = async (id, key, value) => { saved.push({ id, key, value }); settings[key] = value; };
delete globalThis.WallHeight;

const H = await import("../heights.js");
const wh = await import("../compat/wall-height.js");

ok(!H.builtInActive() && !wh.isActive(), "before install: no heights");
mods.get("wall-height").active = true;
ok(H.installHeights() === false && wrappers.length === 0, "Wall Height active: not installed");
mods.get("wall-height").active = false;
const libWrapperOk = globalThis.libWrapper.register;
globalThis.libWrapper.register = (id, target, ...rest) => {
  if (target.endsWith("_testEdgeInclusion")) throw new Error("no such method");
  return libWrapperOk(id, target, ...rest);
};
ok(H.installHeights() === false && !H.builtInActive(), "no _testEdgeInclusion to wrap: not installed");
ok(wrappers.length === 0 && !("losHeight" in TokenPlaceable.prototype) && !globalThis.WallHeight, "no _testEdgeInclusion to wrap: nothing else left behind");
globalThis.libWrapper.register = libWrapperOk;
ok(H.installHeights() === true && H.builtInActive(), "Wall Height inactive, libWrapper present: installed");
ok(H.installHeights() === false, "installed once");
const targets = wrappers.map(w => w.target);
for (const t of ["ClockwiseSweepPolygon.prototype._testEdgeInclusion", "ClockwiseSweepPolygon.prototype.initialize", "Token.prototype._getVisionSourceData", "Token.prototype._getLightSourceData", "Token.objectClass.prototype._onUpdate", "DoorControl.prototype.isVisible", "DoorMesh.prototype.elevation", "DoorMesh.prototype.sort", "Wall.prototype.refresh"])
  ok(targets.some(x => x.endsWith(t)), `wraps ${t}`);
ok(wrappers.every(w => w.id === "wall-profile"), "registered under this module's id");
ok(globalThis.WallHeight?.provider === "wall-profile", "globalThis.WallHeight from this module");
ok(wh.isActive() && wh.heightsApply(), "the compat layer sees heights");
ok(typeof hooks.updateWall?.[0] === "function" && typeof hooks.controlToken?.[0] === "function", "hooks for wall and token changes");

// Bounds
const doc = f => ({ flags: { "wall-profile": f } });
ok(H.getWallBounds(doc({ top: null, bottom: 2 })).top === Infinity && H.getWallBounds(doc({ top: null, bottom: 2 })).bottom === 2, "null top: no limit");
ok(H.getWallBounds({}).bottom === -Infinity, "no flags: unbounded");
ok(wh.getBounds(doc({ top: 10, bottom: 0 })).top === 10, "compat reads through globalThis.WallHeight");

// Line of sight: a wall blocks a sweep whose span lies within its band.
const edge = (bottom, top) => ({ object: { document: doc({ bottom, top }) } });
const sweep = object => ({ config: { source: { object } } });
const yes = () => true;
ok(H.testEdgeInclusion.call(sweep({ b: 6, t: 6 }), yes, edge(0, 10)) === true, "eye within the band: blocked");
ok(H.testEdgeInclusion.call(sweep({ b: 12, t: 12 }), yes, edge(0, 10)) === false, "eye above the top: sees over");
ok(H.testEdgeInclusion.call(sweep({ b: 0, t: 12 }), yes, edge(0, 10)) === false, "movement span taller than the wall: passes");
ok(H.testEdgeInclusion.call(sweep({ b: 6, t: 6 }), () => false, edge(0, 10)) === false, "core excluded it: stays excluded");
ok(H.testEdgeInclusion.call(sweep(null), yes, edge(0, 10)) === true, "no source object: core's answer");
canvas.scene.flags["wall-profile"] = { advancedVision: false };
ok(H.testEdgeInclusion.call(sweep({ b: 12, t: 12 }), yes, edge(0, 10)) === true, "Advanced Vision off: core's answer");
canvas.scene.flags["wall-profile"] = {};

// Token eye height
const tokenDoc = (extra = {}) => ({ elevation: 10, width: 1, height: 1, texture: { scaleX: 1, scaleY: 1 }, flags: {}, ...extra });
const placed = d => Object.assign(Object.create(TokenPlaceable.prototype), { document: d });
ok(near(H.baseEye({ document: tokenDoc() }), 10 + 0.89 * 5), "automatic: elevation + 0.89 × distance × size");
ok(near(H.baseEye({ document: tokenDoc({ width: 2, height: 2 }) }), 10 + 0.89 * 5 * 2), "size 2: twice as high");
ok(H.baseEye({ document: tokenDoc({ flags: { "wall-profile": { tokenHeight: 3 } } }) }) === 13, "own Token Height wins");
settings.autoTokenHeight = false;
ok(H.baseEye({ document: tokenDoc() }) === 16, "automatic off: Default Token Height (6)");
settings.defaultTokenHeight = 8;
ok(H.baseEye({ document: tokenDoc() }) === 18, "Default Token Height from settings");
delete settings.autoTokenHeight; delete settings.defaultTokenHeight;
ok(near(placed(tokenDoc()).losHeight, 10 + 0.89 * 5), "Token#losHeight defined");
ok(near(placed(tokenDoc({ depth: 2 })).losHeight, 10 + 0.89 * 5 * 2), "Z size 2 with Eye Height From Token Depth");
settings.eyeFromDepth = false;
ok(near(placed(tokenDoc({ depth: 2 })).losHeight, 10 + 0.89 * 5), "Eye Height From Token Depth off: X / Y size");
delete settings.eyeFromDepth;

// Sweep spans
const init = (origin, config) => { const seen = []; H.sweepInitialize((o, c) => seen.push([o, c]), origin, config); return seen.length === 1; };
const t = placed(tokenDoc());
init({ x: 0, y: 0 }, { type: "sight", source: { object: t } });
ok(near(t.b, t.losHeight) && near(t.t, t.losHeight), "token sight: b = t = eye");
init({ x: 0, y: 0 }, { type: "move", source: { object: t } });
ok(t.b === 10 && near(t.t, t.losHeight), "token movement: feet to eye");
init({ x: 0, y: 0, b: 1, t: 2 }, { type: "sight", source: { object: t } });
ok(t.b === 1 && t.t === 2, "origin's own b / t win");
const light = Object.assign(Object.create(AmbientLight.prototype), { document: { elevation: 4, flags: { "wall-profile": { rangeTop: 9 } } } });
init({ x: 0, y: 0 }, { type: "light", source: { object: light } });
ok(light.b === 4 && light.t === 9, "light with Advanced Lighting (on everywhere by default): its own range");
settings.advancedLighting = false;
init({ x: 0, y: 0 }, { type: "light", source: { object: light } });
ok(light.b === 4 && light.t === 9, "Advanced Lighting off, no token controlled: its own range");

// Doors follow the controlled token's eye.
canvas.tokens.controlled = [placed(tokenDoc({ elevation: 20, sight: { enabled: true } }))];
H.updateCurrentTokenElevation();
ok(near(H.currentTokenElevation(), 20 + 0.89 * 5), "controlled token's eye tracked");
ok(perception.length > 0, "perception updated when it changes");
init({ x: 0, y: 0 }, { type: "light", source: { object: light } });
ok(near(light.b, H.currentTokenElevation()) && near(light.t, H.currentTokenElevation()), "Advanced Lighting off: the controlled token's eye");
light.document.flags["wall-profile"].advancedLighting = true;
init({ x: 0, y: 0 }, { type: "light", source: { object: light } });
ok(light.b === 4 && light.t === 9, "the light's own Advanced Lighting");
delete settings.advancedLighting;
const meshes = [{ visible: true }];
const door = (bottom, top) => ({ wall: { document: doc({ bottom, top }), doorMeshes: meshes } });
ok(H.doorVisible.call(door(0, 10), yes) === false && meshes[0].visible === false, "door below the eye: hidden with its mesh");
ok(H.doorVisible.call(door(20, 30), yes) === true && meshes[0].visible === true, "door around the eye: shown");
ok(H.doorVisible.call(door(20, 30), () => false) === false && meshes[0].visible === true, "control out of sight: mesh left to core");
canvas.tokens.controlled = [];
H.updateCurrentTokenElevation();
ok(H.currentTokenElevation() === null && H.doorVisible.call(door(0, 10), yes) === true, "GM with nothing controlled: every door");

// Door meshes sit at the wall's bottom.
const mesh = b => ({ object: { document: doc({ bottom: b }) } });
ok(H.doorMeshElevation.call(mesh(5), () => 0) === 5.001 && H.doorMeshSort.call(mesh(5), () => 0) === Infinity, "door mesh raised to its bottom");
ok(H.doorMeshElevation.call(mesh(null), () => 7) === 7, "no bottom: core's elevation");

// Labels
ok(H.labelText({ top: 10, bottom: -Infinity }) === "10 / -Inf" && H.labelText({ top: Infinity, bottom: 0 }) === "Inf / 0", "label text as Wall Height's");
ok(H.labelsShown({ top: 10, bottom: -Infinity }) && !H.labelsShown({ top: Infinity, bottom: -Infinity }), "labels only on walls with a height");
settings.wallLabels = false;
ok(!H.labelsShown({ top: 10, bottom: 0 }) && globalThis.WallHeight._enableWallText === false, "Show Wall Heights off");
delete settings.wallLabels;

// Labels redrawn when Show Wall Heights or the scene's Advanced Vision changes.
const refreshed = [];
canvas.walls = { placeables: [{ refresh: () => refreshed.push("wall") }] };
const configs = {};
H.registerHeightSettings((key, config) => { configs[key] = config; });
configs.wallLabels.onChange(false);
ok(refreshed.length === 1, "Show Wall Heights toggled: walls refreshed");
const sceneHooks = hooks.updateScene;
sceneHooks.forEach(f => f(canvas.scene, { flags: { "wall-profile": { advancedVision: false } } }));
ok(refreshed.length === 2, "Advanced Vision toggled: walls refreshed");
sceneHooks.forEach(f => f(canvas.scene, { name: "Renamed" }));
ok(refreshed.length === 2, "other scene changes: no refresh");
hooks.updateWall.forEach(f => f({ object: { refresh: () => refreshed.push("one") } }, { flags: { "wall-profile": {} } }));
ok(refreshed.at(-1) === "one", "wall heights changed or removed: that wall refreshed");
delete canvas.walls;

// Wall Height's saved world settings, copied once.
const stored = { "wall-height.autoLOSHeight": "false", "wall-height.losHeightMulti": "0.5", "wall-height.enableWallText": "\"yes\"" };
game.settings.storage = new Map([["world", { getSetting: k => (k in stored ? { value: stored[k] } : undefined) }]]);
ok(await H.importWallHeightSettings() === 2, "two settings copied");
ok(settings.autoTokenHeight === false && settings.tokenHeightMultiplier === 0.5, "values carried across");
ok(!saved.some(s => s.key === "wallLabels"), "a value of the wrong type is skipped");
ok(settings.heightsImported === true && await H.importWallHeightSettings() === 0, "only once");
const toward = deg => [Math.cos(deg * Math.PI / 180), Math.sin(deg * Math.PI / 180)];
ok(near(H.uprightAngle(0, 0, ...toward(-170)), 10), "label at -170°: turned upright to 10°");
ok(near(H.uprightAngle(0, 0, ...toward(-100)), 80), "label at -100°: turned upright to 80°");
done();
