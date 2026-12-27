import { beforeEach, describe, expect, it, vi } from "vitest";
import { mods } from "./stubs.mjs";
import { storedValue } from "../../node_modules/panel-kit/lib/settings.js";
import { HEIGHT_FLAGS } from "../../scripts/core/flag-schema.js";
import { lightRangeTop, wallBounds } from "../../scripts/host/height-flags.js";

const HOST = Symbol.for("rune-goblin.panel-host.1");
const { contributeSections, followHeights, lightRange, standDownForOldNeighbours, wallHeights } = await import("../../scripts/ui/live-windows.js");

const flags = own => ({ flags: { "wall-profile": own } });
const session = values => ({ get: name => values[name] ?? null, subscribe: () => () => {} });

describe("the schema holds the readers in height-flags.js", () => {
  for (const raw of [undefined, null, 0, 12.5, -40]) it(`a stored ${raw}`, () => {
    expect(wallBounds(flags({ top: raw, bottom: raw }))).toEqual({ top: storedValue(HEIGHT_FLAGS.top, raw) ?? Infinity, bottom: storedValue(HEIGHT_FLAGS.bottom, raw) ?? -Infinity });
    expect(lightRangeTop(flags({ rangeTop: raw }))).toBe(storedValue(HEIGHT_FLAGS.rangeTop, raw));
  });
});

describe("the sections", () => {
  it("draw themselves from the session", () => {
    const target = {};
    wallHeights.mount(target, { document: flags({}), session: session({ "flags.wall-profile.top": 10 }) });
    expect(target.innerHTML).toMatch(/name="flags.wall-profile.top" value="10" placeholder="Infinity"/);
    expect(target.innerHTML).toMatch(/name="flags.wall-profile.bottom" value="" placeholder="-Infinity"/);
  });
  it("Range top in the scene's units", () => {
    const target = {};
    lightRange.mount(target, { document: { parent: { grid: { units: "ft" } } }, session: session({ "flags.wall-profile.rangeTop": 15 }) });
    expect(target.innerHTML).toMatch(/\(ft\).*name="flags.wall-profile.rangeTop" value="15"/);
  });
  it("stand down where the scene's Advanced Vision is off", () => {
    canvas.scene.flags["wall-profile"] = { advancedVision: false };
    try { expect([wallHeights.when(), lightRange.when()]).toEqual([false, false]); }
    finally { canvas.scene.flags["wall-profile"] = {}; }
    expect([wallHeights.when(), lightRange.when()]).toEqual([true, true]);
  });
  it("wait for the host of whichever kit copy is newest", () => {
    delete globalThis[HOST];
    contributeSections();
    expect(globalThis[HOST].waiting.map(({ ref }) => ref.id)).toEqual(["heights", "range-top"]);
  });
});

it("a dragged height redraws sight, light and the label once for each new value, and nothing for another field", () => {
  const updates = [], doc = { ...flags({ top: 10, bottom: 0 }), object: { refresh: vi.fn() } };
  canvas.perception = { update: given => updates.push(given) };
  let hear;
  followHeights({ document: doc, session: { subscribe: listener => { hear = listener; } } });
  hear([]);
  expect(updates).toEqual([]);
  doc.flags["wall-profile"].top = 12;
  hear([]);
  hear([]);
  expect(updates.filter(({ initializeLightSources, initializeVision }) => initializeLightSources && initializeVision)).toHaveLength(1);
  expect(doc.object.refresh).toHaveBeenCalledTimes(1);
});

describe("a neighbour from before the host", () => {
  let stood;
  beforeEach(() => {
    stood = [];
    globalThis[HOST] = { candidates: [], waiting: [], chosen: { standDown: kind => stood.push(kind) } };
    game.settings.settings = new Map();
    CONFIG.AmbientLight = { sheetClasses: { base: { "core.AmbientLightConfig": { cls: class {} } } } };
    mods.delete("slow-doors");
    mods.delete("penumbra");
  });
  it("a Slow Doors with a live setting of its own keeps saving the wall window", () => {
    mods.set("slow-doors", { active: true });
    game.settings.settings.set("slow-doors.liveWallConfig", {});
    standDownForOldNeighbours();
    expect(stood).toEqual(["wall"]);
  });
  it("a Slow Doors without one leaves it to the session", () => {
    mods.set("slow-doors", { active: true });
    standDownForOldNeighbours();
    expect(stood).toEqual([]);
  });
  it("Penumbra keeps saving the light window until it registers a live sheet", () => {
    mods.set("penumbra", { active: true });
    standDownForOldNeighbours();
    CONFIG.AmbientLight.sheetClasses.base.penumbra = { cls: class { static [Symbol.for("rune-goblin.panel-live-sheet.1")] = true; } };
    standDownForOldNeighbours();
    expect(stood).toEqual(["light"]);
  });
});
