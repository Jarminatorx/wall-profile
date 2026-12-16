// The heights in Foundry's line of sight (sight-wrappers.js).
import { mods, settings, ok, near, done } from "./stubs.mjs";
mods.set("levelsautocover", { active: false });

const hooks = {}; globalThis.Hooks = { on: (n, f) => (hooks[n] ??= []).push(f), once: (n, f) => (hooks[n] ??= []).push(f) };
const wrappers = [];
globalThis.libWrapper = { register: (id, target, fn, type, opts) => wrappers.push({ id, target, fn, type, opts }) };
class TokenPlaceable {}
class AmbientLight {}
class AmbientSound {}
Object.assign(globalThis.foundry.canvas.placeables, { Token: TokenPlaceable, AmbientLight, AmbientSound });
const perception = [];
Object.assign(globalThis.canvas, { scene: { flags: {}, dimensions: { distance: 5 } }, perception: { update: o => perception.push(o) }, tokens: { controlled: [], placeables: [] } });

const H = await import("../sight-wrappers.js");
const L = await import("../wall-label.js");

ok(H.installHeights() === true && H.installHeights() === false, "installed once");
const targets = wrappers.map(w => w.target);
for (const t of ["ClockwiseSweepPolygon.prototype._testEdgeInclusion", "ClockwiseSweepPolygon.prototype.initialize", "Token.prototype._getVisionSourceData", "Token.prototype._getLightSourceData", "Token.objectClass.prototype._onUpdate", "DoorControl.prototype.isVisible", "DoorMesh.prototype.elevation", "DoorMesh.prototype.sort", "Wall.prototype.refresh"])
  ok(targets.some(x => x.endsWith(t)), `wraps ${t}`);
ok(wrappers.every(w => w.id === "wall-profile"), "registered under this module's id");
ok(!("WallHeight" in globalThis) && !("losHeight" in TokenPlaceable.prototype), "no globalThis.WallHeight, no Token#losHeight");
ok(typeof hooks.updateWall?.[0] === "function" && typeof hooks.controlToken?.[0] === "function", "hooks for wall and token changes");

// Line of sight: a wall blocks a sweep whose span lies within its band.
const doc = f => ({ flags: { "wall-profile": f } });
const edge = (bottom, top) => ({ object: { document: doc({ bottom, top }) } });
const sweep = span => { const poly = {}; if (span) H.setSpan(poly, span); return poly; };
const yes = () => true;
ok(H.testEdgeInclusion.call(sweep({ b: 6, t: 6 }), yes, edge(0, 10)) === true, "eye within the band: blocked");
ok(H.testEdgeInclusion.call(sweep({ b: 12, t: 12 }), yes, edge(0, 10)) === false, "eye above the top: sees over");
ok(H.testEdgeInclusion.call(sweep({ b: 0, t: 12 }), yes, edge(0, 10)) === false, "movement span taller than the wall: passes");
ok(H.testEdgeInclusion.call(sweep({ b: 6, t: 6 }), () => false, edge(0, 10)) === false, "core excluded it: stays excluded");
ok(H.testEdgeInclusion.call(sweep(null), yes, edge(0, 10)) === true, "no span: core's answer");
canvas.scene.flags["wall-profile"] = { advancedVision: false };
ok(H.testEdgeInclusion.call(sweep({ b: 12, t: 12 }), yes, edge(0, 10)) === true, "Advanced Vision off: core's answer");
canvas.scene.flags["wall-profile"] = {};

// Token eye height
const tokenDoc = (extra = {}) => ({ elevation: 10, width: 1, height: 1, texture: { scaleX: 1, scaleY: 1 }, flags: {}, ...extra });
const placed = d => Object.assign(Object.create(TokenPlaceable.prototype), { document: d });
ok(near(H.eye({ document: tokenDoc() }), 10 + 0.89 * 5), "automatic: elevation + 0.89 × distance × size");
ok(near(H.eye({ document: tokenDoc({ width: 2, height: 2 }) }), 10 + 0.89 * 5 * 2), "size 2: twice as high");
ok(H.eye({ document: tokenDoc({ flags: { "wall-profile": { tokenHeight: 3 } } }) }) === 13, "own Token Height wins");
settings.autoTokenHeight = false;
ok(H.eye({ document: tokenDoc() }) === 16, "automatic off: Default Token Height (6)");
settings.defaultTokenHeight = 8;
ok(H.eye({ document: tokenDoc() }) === 18, "Default Token Height from settings");
delete settings.autoTokenHeight; delete settings.defaultTokenHeight;
mods.get("levelsautocover").active = true;
ok(near(H.eye({ document: tokenDoc({ flags: { levelsautocover: { ducking: true } } }) }), 10 + 0.89 * 5 / 3), "ducking with Levels Auto Cover: a third");
mods.get("levelsautocover").active = false;
const tokDoc = { documentName: "Token", ...tokenDoc() };
ok(H.sourceBounds(tokDoc).bottom === 10 && near(H.sourceBounds(tokDoc).top, 10 + 0.89 * 5), "a token's bounds: feet to eye");
ok(H.sourceBounds({ elevation: 4, flags: { "wall-profile": { rangeTop: 9 } } }).top === 9, "a light's bounds: its range top");
ok(H.sourceBounds({ elevation: 4, flags: {} }).top === 4, "no range top: its elevation");

// Sweep spans
const init = (object, type) => { const poly = {}; H.sweepInitialize.call(poly, () => {}, { x: 0, y: 0 }, { type, source: { object } }); return H.spanOf(poly); };
const t = placed(tokenDoc());
ok(near(init(t, "sight").b, H.eye(t)) && near(init(t, "sight").t, H.eye(t)), "token sight: b = t = eye");
ok(init(t, "move").b === 10 && near(init(t, "move").t, H.eye(t)), "token movement: feet to eye");
const light = Object.assign(Object.create(AmbientLight.prototype), { document: { elevation: 4, flags: { "wall-profile": { rangeTop: 9 } } } });
ok(init(light, "light").b === 4 && init(light, "light").t === 9, "light with Advanced Lighting (on everywhere by default): its own range");
settings.advancedLighting = false;
ok(init(light, "light").t === 9, "Advanced Lighting off, no token controlled: its own range");

// Doors and lights follow the controlled token's eye.
canvas.tokens.controlled = [placed(tokenDoc({ elevation: 20, sight: { enabled: true } }))];
H.updateCurrentTokenElevation();
ok(near(H.currentTokenElevation(), 20 + 0.89 * 5), "controlled token's eye tracked");
ok(perception.length > 0, "perception updated when it changes");
ok(near(init(light, "light").b, H.currentTokenElevation()) && near(init(light, "light").t, H.currentTokenElevation()), "Advanced Lighting off: the controlled token's eye");
light.document.flags["wall-profile"].advancedLighting = true;
ok(init(light, "light").b === 4 && init(light, "light").t === 9, "the light's own Advanced Lighting");
delete settings.advancedLighting;
const meshes = [{ visible: true }];
const door = (bottom, top) => ({ wall: { document: doc({ bottom, top }), doorMeshes: meshes } });
ok(H.doorVisible.call(door(0, 10), yes) === false && meshes[0].visible === false, "door below the eye: hidden with its mesh");
ok(H.doorVisible.call(door(20, 30), yes) === true && meshes[0].visible === true, "door around the eye: shown");
ok(H.doorVisible.call(door(20, 30), () => false) === false && meshes[0].visible === true, "control out of sight: mesh left to core");
canvas.tokens.controlled = [];
H.updateCurrentTokenElevation();
ok(H.currentTokenElevation() === null && H.doorVisible.call(door(0, 10), yes) === true, "GM with nothing controlled: every door");

// A token update that moves its eye redraws the sources.
const mover = placed(tokenDoc());
H.tokenOnUpdate.call(mover, () => {});
const before = perception.length;
H.tokenOnUpdate.call(mover, () => {});
ok(perception.length === before, "same eye: nothing redrawn");
mover.document.flags["wall-profile"] = { tokenHeight: 2 };
H.tokenOnUpdate.call(mover, () => {});
ok(perception.length === before + 1, "Token Height changed: sources redrawn");
const data = H.sourceDataAtEye.call(mover, () => ({ elevation: 10 }));
ok(data.elevation === 12, "vision and light source data at the eye");

// Door meshes sit at the wall's bottom.
const mesh = b => ({ object: { document: doc({ bottom: b }) } });
ok(H.doorMeshElevation.call(mesh(5), () => 0) === 5.001 && H.doorMeshSort.call(mesh(5), () => 0) === Infinity, "door mesh raised to its bottom");
ok(H.doorMeshElevation.call(mesh(null), () => 7) === 7, "no bottom: core's elevation");

// Labels
ok(L.labelText({ top: 10, bottom: -Infinity }) === "10 / -Inf" && L.labelText({ top: Infinity, bottom: 0 }) === "Inf / 0", "label text");
ok(L.labelsShown({ top: 10, bottom: -Infinity }) && !L.labelsShown({ top: Infinity, bottom: -Infinity }), "labels only on walls with a height");
settings.wallLabels = false;
ok(!L.labelsShown({ top: 10, bottom: 0 }), "Show Wall Heights off");
delete settings.wallLabels;
const toward = deg => [Math.cos(deg * Math.PI / 180), Math.sin(deg * Math.PI / 180)];
ok(near(L.uprightAngle(0, 0, ...toward(-170)), 10), "label at -170°: turned upright to 10°");
ok(near(L.uprightAngle(0, 0, ...toward(-100)), 80), "label at -100°: turned upright to 80°");

// Labels redrawn when Show Wall Heights, the scene's Advanced Vision or a wall's heights change, on any layer.
const refreshed = [];
canvas.walls = { placeables: [{ refresh: () => refreshed.push("wall") }] };
const configs = {};
H.registerHeightSettings((key, config) => { configs[key] = config; });
configs.wallLabels.onChange(false);
ok(refreshed.length === 1, "Show Wall Heights toggled: walls refreshed");
hooks.updateScene.forEach(f => f(canvas.scene, { flags: { "wall-profile": { advancedVision: false } } }));
ok(refreshed.length === 2, "Advanced Vision toggled: walls refreshed");
hooks.updateScene.forEach(f => f(canvas.scene, { name: "Renamed" }));
ok(refreshed.length === 2, "other scene changes: no refresh");
hooks.updateWall.forEach(f => f({ object: { refresh: () => refreshed.push("one") } }, { flags: { "wall-profile": {} } }));
ok(refreshed.at(-1) === "one", "wall heights changed: that wall refreshed");
hooks.updateWall.forEach(f => f({ object: { refresh: () => refreshed.push("dotted") } }, { "flags.wall-profile.bottom": 2 }));
ok(refreshed.at(-1) === "dotted", "dotted keys too");
hooks.updateWall.forEach(f => f({ object: { refresh: () => refreshed.push("door") } }, { door: 1 }));
ok(refreshed.at(-1) === "dotted", "other changes: no refresh");
done();
