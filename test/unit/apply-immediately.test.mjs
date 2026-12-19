// 0.4.10: Apply Wall Changes Immediately, for every wall.
import { describe, it, expect, afterAll } from "vitest";
import { settings, mods } from "./stubs.mjs";
const W = await import("../../wall-config.js");

function windowFor(doc) {
  const listeners = [];
  const inputs = [];
  const fields = {};
  const root = {
    addEventListener: (type, fn, opts) => { (type === "input" ? inputs : listeners).push({ fn, signal: opts?.signal }); },
    querySelector: sel => fields[/name="([^"]+)"/.exec(sel)?.[1]] ?? null
  };
  const fire = async el => { for (const l of listeners) if (!l.signal?.aborted) await l.fn({ target: el }); };
  const type = async el => { for (const l of inputs) if (!l.signal?.aborted) await l.fn({ target: el }); };
  return { app: { document: doc }, root, fields, fire, type };
}
const field = (name, value, extra = {}) => ({ name, value, type: "text", closest: () => null, ...extra });
const updates = [];
const doc = { isOwner: true, c: [0, 0, 100, 0], update: async (d, o) => { updates.push([d, o]); } };
const pause = () => new Promise(r => setTimeout(r, W.TYPING_PAUSE_MS + 50));

let w = windowFor(doc);
let n, before;

describe("saving changes", () => {
  it("on by default, no Slow Doors: watching", () => {
    expect(W.watchChanges(w.app, w.root)).toBe(true);
  });
  it("a number saved at once, without redrawing the window", async () => {
    await w.fire(field("flags.wall-profile.top", "50", { type: "number" }));
    expect(updates.at(-1)).toEqual([{ "flags.wall-profile.top": 50 }, { render: false }]);
  });
  it("an emptied number: null (no limit)", async () => {
    await w.fire(field("flags.wall-profile.bottom", "", { type: "number" }));
    expect(updates.at(-1)[0]["flags.wall-profile.bottom"]).toBeNull();
  });
  it("a select", async () => {
    await w.fire(field("door", "1", { type: "select-one" }));
    expect(updates.at(-1)[0].door).toBe("1");
  });
  it("a checkbox", async () => {
    await w.fire(field("dir", "", { type: "checkbox", checked: true }));
    expect(updates.at(-1)[0].dir).toBe(true);
  });
  it("a coordinate: the whole set of points", async () => {
    w.fields["c.0"] = { value: "10" }; w.fields["c.1"] = { value: "0" }; w.fields["c.2"] = { value: "100" }; w.fields["c.3"] = { value: "5" };
    await w.fire(field("c.3", "5", { type: "number" }));
    expect(updates.at(-1)[0]).toEqual({ c: [10, 0, 100, 5] });
  });
  it("disabled, unnamed and Slow Doors' own fields left alone", async () => {
    n = updates.length;
    await w.fire(field("x", "1", { disabled: true }));
    await w.fire(field("", "1"));
    await w.fire(field("flags.slow-doors.enabled", "1", { closest: sel => sel.includes(".sd-section") ? {} : null }));
    expect(updates).toHaveLength(n);
  });
  it("a wall you don't own: nothing saved", async () => {
    const notMine = { ...doc, isOwner: false };
    const w2 = windowFor(notMine); W.watchChanges(w2.app, w2.root);
    await w2.fire(field("door", "1"));
    expect(updates).toHaveLength(n);
  });
});

describe("watching again (the window redrawn) replaces the old watch", () => {
  it("redrawn window: one save per change", async () => {
    W.watchChanges(w.app, w.root);
    await w.fire(field("door", "2"));
    expect(updates).toHaveLength(n + 1);
  });
});

describe("typing: saved once typing pauses, not on every key", () => {
  it("typing: nothing saved yet", async () => {
    before = updates.length;
    await w.type(field("threshold.sight", "1", { type: "number" }));
    await w.type(field("threshold.sight", "11", { type: "number" }));
    expect(updates).toHaveLength(before);
  });
  it("a pause in typing: saved once, the last value", async () => {
    await pause();
    expect(updates).toHaveLength(before + 1);
    expect(updates.at(-1)[0]["threshold.sight"]).toBe(11);
  });
  it("a half-typed or emptied number: not saved until change", async () => {
    await w.type(field("flags.wall-profile.top", "-", { type: "number" }));
    await pause();
    await w.type(field("flags.wall-profile.top", "", { type: "number" }));
    await pause();
    expect(updates).toHaveLength(before + 1);
  });
  it("selects save on change only", async () => {
    await w.type(field("door", "1", { type: "select-one" }));
    await pause();
    expect(updates).toHaveLength(before + 1);
  });
});

describe("off, or Slow Doors' own on: stands aside", () => {
  const getSetting = game.settings.get;
  const liveWallConfig = value => { game.settings.get = (id, key) => id === "slow-doors" && key === "liveWallConfig" ? value : getSetting(id, key); };
  afterAll(() => {
    game.settings.get = getSetting; mods.delete("slow-doors");
  });
  it("setting off: not watching", () => {
    settings.applyImmediately = false;
    w = windowFor(doc);
    expect(W.watchChanges(w.app, w.root)).toBe(false);
  });
  it("Slow Doors' Apply Wall Changes Immediately on: stands aside", () => {
    settings.applyImmediately = true;
    mods.set("slow-doors", { active: true });
    liveWallConfig(true);
    w = windowFor(doc);
    expect(W.watchChanges(w.app, w.root)).toBe(false);
  });
  it("Slow Doors' off: this one works", () => {
    liveWallConfig(false);
    w = windowFor(doc);
    expect(W.watchChanges(w.app, w.root)).toBe(true);
  });
});
