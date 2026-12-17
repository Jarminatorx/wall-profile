// Default Wall Height: walls with no top stop at it in sweeps and strips; the
// wall sheet, the wheel and the labels keep the stored bounds.
import { createRequire } from "node:module";
import { Token, wall, wallEdge, mods, settings, ok, done } from "./stubs.mjs";
globalThis.ClipperLib = createRequire(import.meta.url)("clipper-lib");
const hooks = {}, called = [];
globalThis.Hooks = { on: (n, f) => (hooks[n] ??= []).push(f), once: (n, f) => (hooks[n] ??= []).push(f), callAll: (n, ...a) => called.push([n, ...a]) };
canvas.level = { elevation: { base: 0 } };
canvas.dimensions = { size: 100, distance: 5 };
canvas.perception = { update() {} };

const H = await import("../sight-wrappers.js");
const S = await import("../shadow-strips.js");
const C = await import("../height-config.js");
const WS = await import("../wall-scroll.js");
const { registerSettings } = await import("../settings.js");
const { makeApi } = await import("../api.js");
const api = makeApi();

const yes = () => true;
const edge = (bottom, top) => ({ object: wall("w", bottom, top) });
const sweep = (b, t, level) => { const poly = level ? { level } : {}; H.setSpan(poly, { b, t }); return poly; };
const blocks = (poly, e) => H.testEdgeInclusion.call(poly, yes, e);

// Sweeps
ok(blocks(sweep(12, 12), edge(0, null)) === true, "default 0: a wall with no top blocks an eye at any height");
settings.defaultWallHeight = 10;
ok(blocks(sweep(12, 12), edge(0, null)) === false, "default 10: an eye at 12 sees over a wall from 0");
ok(blocks(sweep(6, 6), edge(0, null)) === true, "...an eye at 6 is blocked");
ok(blocks(sweep(12, 12), edge(5, null)) === true, "counted from the wall's own bottom (5 to 15)");
ok(blocks(sweep(12, 12), edge(0, 11)) === false && blocks(sweep(10.5, 10.5), edge(0, 11)) === true, "a wall's own top wins over the default");
ok(blocks(sweep(25, 25, { elevation: { base: 20 } }), edge(null, null)) === true, "no bottom: counted from the sweep's level floor (20 to 30)");
ok(blocks(sweep(31, 31, { elevation: { base: 20 } }), edge(null, null)) === false, "...an eye at 31 sees over it");
ok(blocks(sweep(25, 25), edge(null, null)) === false, "...and from the viewed level's floor without one");
canvas.scene.flags["wall-profile"] = { advancedVision: false };
ok(blocks(sweep(12, 12), edge(0, null)) === true, "Advanced Vision off: full height");
canvas.scene.flags["wall-profile"] = {};

// Shadow strips
const token = Object.assign(new Token(19.5, 0), { id: "t", w: 100, h: 100 });
function source(edges, base = 0) {
  const los = { origin: { x: 0, y: 0 }, getBounds: () => ({ x: -3000, y: -3000, width: 6000, height: 6000 }), level: { id: `L${Math.random()}`, elevation: { base } }, edges: new Set(), config: {} };
  los.level.edges = { getEdges: () => new Set(edges) };
  return { object: token, los, shape: { points: [] }, light: { points: [] }, hasActiveLayer: true };
}
let info = S.sourceInfo(source([wallEdge(wall("s", 0, null), -500, 60, 500, 60)]));
ok(info.walls.length === 1 && info.walls[0].top === 10, "strips: a wall with no top gets one at the default");
info = S.sourceInfo(source([wallEdge(wall("f", null, null), -500, 60, 500, 60)], 5));
ok(info.walls.length === 1 && info.walls[0].top === 15, "strips: no bottom, counted from the sight's level floor");
settings.defaultWallHeight = 0;
info = S.sourceInfo(source([wallEdge(wall("z", 0, null), -500, 60, 500, 60)]));
ok(info.walls.length === 0, "strips: default 0, no strip");
settings.defaultWallHeight = 10;
canvas.scene.flags["wall-profile"] = { advancedVision: false };
ok(S.sourceInfo(source([wallEdge(wall("o", 0, null), -500, 60, 500, 60)])) === null, "strips: Advanced Vision off, none");
canvas.scene.flags["wall-profile"] = {};

// Doors follow the controlled token's eye against effective bounds
const viewer = new Token(12, 0);
viewer.document.sight = { enabled: true };
canvas.tokens = { controlled: [viewer] };
H.updateCurrentTokenElevation();
ok(H.doorVisible.call({ wall: { document: wall("d", 0, null).document, doorMeshes: [] } }, yes) === false, "a door with no top: hidden from an eye above the default");
canvas.tokens.controlled = [];

// The api
ok(api.defaultWallHeight() === 10, "api.defaultWallHeight");
const g = api.getWallBounds(wall("a", null, null), { level: { elevation: { base: 4 } } });
ok(g.bottom === -Infinity && g.top === 14, "api.getWallBounds: effective, from the given level's floor");
ok(api.getWallBounds(wall("a", null, null)).top === 10, "...the viewed level without a context");
ok(api.getWallBounds(wall("a", 2, 7)).top === 7, "...a wall's own top unchanged");

// Stored bounds where people edit heights
{
  let html = "";
  const root = Object.assign(new HTMLElement(), { querySelector: sel => (sel.includes('"door"') ? { closest: () => ({ insertAdjacentHTML: (_, h) => { html = h; } }) } : null) });
  C.renderWallConfig({ document: wall("c", 0, null).document, setPosition() {} }, root);
  ok(/name="flags.wall-profile.top" value=""/.test(html), "wall sheet: the top stays blank");
}
{
  const line = { children: [], addChild(c) { this.children.push(c); }, removeChild() {} };
  H.wallRefresh.call({ line, coords: [0, 0, 10, 0], document: wall("l", null, null).document }, () => {});
  ok(line.children.length === 0, "labels: none on a wall with no heights of its own");
}
{
  const label = { name: "wall-profile-label", text: "" };
  const view = { id: "board" };
  const w = { controlled: false, line: { children: [label] }, document: { id: "sc", parent: null, flags: { "wall-profile": { bottom: 0, top: null } }, canUserModify: () => true } };
  settings.defaultWallHeight = 25;
  Object.assign(canvas, { app: { view }, walls: { active: true, hover: w, controlled: [] } });
  WS.onWheel({ target: view, deltaX: 0, deltaY: 100, deltaMode: 0, shiftKey: true, altKey: false, ctrlKey: false, metaKey: false, preventDefault() {}, stopImmediatePropagation() {} });
  ok(label.text === "10 / 0", "wheel: a top with no limit steps from the stored bounds, not the default");
  await WS.save();
}

// The hook
{
  const registered = [];
  game.settings.register = (_, key, cfg) => registered.push({ key, cfg });
  registerSettings({ all: () => {}, sight: () => {}, redraw: () => {}, walls: () => {}, overlay: () => {} });
  const entry = registered.find(r => r.key === "defaultWallHeight");
  ok(entry?.cfg.scope === "world" && entry.cfg.type === Number && entry.cfg.default === 0, "world setting, Number, 0 by default");
  entry.cfg.onChange(12);
  ok(called.some(([n, v]) => n === "wallProfile.defaultWallHeightChanged" && v === 12), "a change calls wallProfile.defaultWallHeightChanged with the value");
  registered.find(r => r.key === "lean").cfg.onChange(false);
  ok(called.length === 1, "other settings call no hook");
}
delete settings.defaultWallHeight;
done();
