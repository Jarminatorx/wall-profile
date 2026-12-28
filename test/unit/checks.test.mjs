// checks/, the guided test Wall Profile ships: its panel is foundry-test's own, every check says what to look for, and
// what it says is what Wall Profile's own sight gives for the scene as shipped.
import { readFileSync, readdirSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { Token, drawnCanvas, reach, settings, sweep, wall, wallEdge } from "./stubs.mjs";
globalThis.ClipperLib = createRequire(import.meta.url)("clipper-lib");
const S = await import("../../scripts/vision/shadow-strips.js");
const { hiddenBehind } = await import("../../scripts/core/geometry.js");
const { seeUnder } = await import("../../scripts/vision/see-under.js");
const { SETTINGS } = await import("../../scripts/host/settings.js");
const { testProblems } = await import("../../checks/panel/scripts/steps.js");

const path = url => fileURLToPath(new URL(url, import.meta.url));
const PANEL = path("../../checks/panel/"), MODULE = path("../../node_modules/foundry-test/module/"), SCENES = path("../../checks/scenes/");
const scenes = Object.fromEntries(readdirSync(SCENES).map(f => JSON.parse(readFileSync(SCENES + f, "utf8"))).filter(s => s.flags["guided-test"]).map(s => [s.flags["guided-test"].checks.key, s]));
const checksOf = key => scenes[key].flags["guided-test"].checks;

describe("the panel and the texts", () => {
  // A test run takes the newest foundry-test, and the panel here may be an older release.
  const versionIn = dir => readFileSync(dir + "scripts/version.js", "utf8");
  it.skipIf(versionIn(PANEL) !== versionIn(MODULE))("holds foundry-test's panel unchanged: npm run checks -- --scenes copies it", () => {
    const files = readdirSync(PANEL, { recursive: true, withFileTypes: true }).filter(f => f.isFile()).map(f => `${f.parentPath.slice(PANEL.length)}/${f.name}`);
    expect(files.length).toBeGreaterThan(5);
    for (const file of files) expect(readFileSync(PANEL + file, "utf8"), file).toBe(readFileSync(MODULE + file, "utf8"));
  });
  it("says for every check what to expect, what passes and what fails", () => {
    expect(Object.keys(scenes).sort()).toEqual(["low", "numbers", "raised"]);
    expect(testProblems(Object.keys(scenes).map(checksOf))).toEqual([]);
  });
  it("sets only settings Wall Profile has, to their defaults", () => {
    for (const key of Object.keys(scenes)) for (const { key: name, value } of checksOf(key).baseline.filter(a => a.do === "setting")) {
      expect(value, name).toBe(SETTINGS[name.replace("wall-profile.", "")]?.default);
    }
  });
});

const merge = (a, b) => { for (const [k, v] of Object.entries(b)) if (v && typeof v === "object" && a[k]) merge(a[k], v); else a[k] = v; return a; };

// What the Player POV token sees in check `n` of a scene, after its setup and, with `pressed`, its button.
function view(key, n, pressed = false) {
  const scene = structuredClone(scenes[key]), { baseline, steps } = checksOf(key);
  const marked = (list, id) => list.find(d => d.flags["guided-test"]?.id === id);
  for (const a of [...baseline, ...steps[n].setup, ...(pressed ? steps[n].press[0].actions : [])]) {
    if (a.do === "update") merge(marked(a.type === "Wall" ? scene.walls : scene.tokens, a.id), a.changes);
    if (a.do === "viewer") Object.assign(marked(scene.tokens, a.id), { x: a.x, y: a.y });
  }
  for (const k of Object.keys(settings)) delete settings[k];
  globalThis.canvas = drawnCanvas();
  const placed = doc => Object.assign(new Token(1), { id: doc._id, w: 100, h: 100, document: { documentName: "Token", ...doc } });
  const centre = doc => ({ x: doc.x + 50, y: doc.y + 50 });
  const edges = scene.walls.map(w => { const { bottom, top } = w.flags["wall-profile"]; return wallEdge(wall(w._id, bottom, top), ...w.c); });
  const pov = marked(scene.tokens, "viewer"), eye = placed(pov), o = centre(pov);
  const los = sweep(o, eye, edges);
  seeUnder(los);
  Object.assign(los, { getBounds: () => ({ x: -2000, y: -2000, width: 6000, height: 6000 }) });
  los.level = { id: `L${Math.random()}`, elevation: { base: 0 }, edges: { getEdges: () => new Set(edges) } };
  const source = { object: eye, los, shape: { points: [] }, light: { points: [] }, hasActiveLayer: true };
  const inReach = p => Math.hypot(p.x - o.x, p.y - o.y) < reach(o, Math.atan2(p.y - o.y, p.x - o.x) * 180 / Math.PI, los.edges);
  const info = S.sourceInfoCopy(source);
  const floor = (x, y) => { const p = { x: x * 100, y: y * 100 }; return inReach(p) && !info.walls.some(w => hiddenBehind(w.vantage ?? info.o, info.eye, w, p, 0, 0)); };
  const shows = id => { const doc = marked(scene.tokens, id), p = centre(doc); return inReach(p) && !S.tokenHidden(source, placed(doc), p); };
  return { floor, shows };
}

describe("what the checks say, by Wall Profile's own sight", () => {
  it("raised 1: the floor shows for almost three squares, with A and not B; none with the wall down", () => {
    const v = view("raised", 0), down = view("raised", 0, true);
    expect([v.floor(9.5, 5.5), v.floor(9.5, 3.4), v.floor(9.5, 2.9), v.shows("a"), v.shows("b")]).toEqual([true, true, false, true, false]);
    expect([down.floor(9.5, 5.5), down.shows("a"), down.shows("b")]).toEqual([false, false, false]);
  });
  it("raised 2: a strip of a square and a half, then the floor, with A and B; none with the token down", () => {
    const v = view("raised", 1), down = view("raised", 1, true);
    expect([v.floor(9.5, 5.8), v.floor(9.5, 4.7), v.floor(9.5, 4.2), v.floor(9.5, 1), v.shows("a"), v.shows("b")]).toEqual([false, false, true, true, true, true]);
    expect([down.floor(9.5, 1), down.shows("a"), down.shows("b")]).toEqual([false, false, false]);
  });
  it("low 1: a strip of almost four squares, then the floor with C; none with a tall wall", () => {
    const v = view("low", 0), tall = view("low", 0, true);
    expect([v.floor(9.5, 5.8), v.floor(9.5, 2.5), v.floor(9.5, 2), v.shows("c")]).toEqual([false, false, true, true]);
    expect([tall.floor(9.5, 2), tall.shows("c")]).toEqual([false, false]);
  });
  it("low 2: A shows, B only once it stands", () => {
    const v = view("low", 1), up = view("low", 1, true);
    expect([v.shows("a"), v.shows("b"), up.shows("b")]).toEqual([true, false, true]);
  });
  it("low 3: next to the wall the strip all but closes and B shows", () => {
    const v = view("low", 2), near = view("low", 2, true);
    expect([v.floor(9.5, 3), v.shows("b"), near.floor(9.5, 5.5), near.shows("b")]).toEqual([false, false, true, true]);
  });
});
