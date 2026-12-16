// 0.4.10: Apply Wall Changes Immediately, for every wall.
import { settings, mods, ok, done } from "./stubs.mjs";
const W = await import("../wall-config.js");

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

let w = windowFor(doc);
ok(W.watchChanges(w.app, w.root) === true, "on by default, no Slow Doors: watching");
await w.fire(field("flags.wall-profile.top", "50", { type: "number" }));
ok(JSON.stringify(updates.at(-1)) === JSON.stringify([{ "flags.wall-profile.top": 50 }, { render: false }]), "a number saved at once, without redrawing the window");
await w.fire(field("flags.wall-profile.bottom", "", { type: "number" }));
ok(updates.at(-1)[0]["flags.wall-profile.bottom"] === null, "an emptied number: null (no limit)");
await w.fire(field("door", "1", { type: "select-one" }));
ok(updates.at(-1)[0].door === "1", "a select");
await w.fire(field("dir", "", { type: "checkbox", checked: true }));
ok(updates.at(-1)[0].dir === true, "a checkbox");
w.fields["c.0"] = { value: "10" }; w.fields["c.1"] = { value: "0" }; w.fields["c.2"] = { value: "100" }; w.fields["c.3"] = { value: "5" };
await w.fire(field("c.3", "5", { type: "number" }));
ok(JSON.stringify(updates.at(-1)[0]) === JSON.stringify({ c: [10, 0, 100, 5] }), "a coordinate: the whole set of points");
const n = updates.length;
await w.fire(field("x", "1", { disabled: true }));
await w.fire(field("", "1"));
await w.fire(field("flags.slow-doors.enabled", "1", { closest: sel => sel.includes(".sd-section") ? {} : null }));
ok(updates.length === n, "disabled, unnamed and Slow Doors' own fields left alone");
const notMine = { ...doc, isOwner: false };
const w2 = windowFor(notMine); W.watchChanges(w2.app, w2.root);
await w2.fire(field("door", "1"));
ok(updates.length === n, "a wall you don't own: nothing saved");

// Watching again (the window redrawn) replaces the old watch
W.watchChanges(w.app, w.root);
await w.fire(field("door", "2"));
ok(updates.length === n + 1, "redrawn window: one save per change");

// Typing: saved once typing pauses, not on every key
const before = updates.length;
await w.type(field("threshold.sight", "1", { type: "number" }));
await w.type(field("threshold.sight", "11", { type: "number" }));
ok(updates.length === before, "typing: nothing saved yet");
await new Promise(r => setTimeout(r, W.TYPING_PAUSE_MS + 50));
ok(updates.length === before + 1 && updates.at(-1)[0]["threshold.sight"] === 11, "a pause in typing: saved once, the last value");
await w.type(field("flags.wall-profile.top", "-", { type: "number" }));
await new Promise(r => setTimeout(r, W.TYPING_PAUSE_MS + 50));
await w.type(field("flags.wall-profile.top", "", { type: "number" }));
await new Promise(r => setTimeout(r, W.TYPING_PAUSE_MS + 50));
ok(updates.length === before + 1, "a half-typed or emptied number: not saved until change");
await w.type(field("door", "1", { type: "select-one" }));
await new Promise(r => setTimeout(r, W.TYPING_PAUSE_MS + 50));
ok(updates.length === before + 1, "selects save on change only");

// Off, or Slow Doors' own on: stands aside
settings.applyImmediately = false;
w = windowFor(doc);
ok(W.watchChanges(w.app, w.root) === false, "setting off: not watching");
settings.applyImmediately = true;
mods.set("slow-doors", { active: true });
const getSetting = game.settings.get;
game.settings.get = (id, key) => id === "slow-doors" && key === "liveWallConfig" ? true : getSetting(id, key);
w = windowFor(doc);
ok(W.watchChanges(w.app, w.root) === false, "Slow Doors' Apply Wall Changes Immediately on: stands aside");
game.settings.get = (id, key) => id === "slow-doors" && key === "liveWallConfig" ? false : getSetting(id, key);
w = windowFor(doc);
ok(W.watchChanges(w.app, w.root) === true, "Slow Doors' off: this one works");
game.settings.get = getSetting; mods.delete("slow-doors");
done();
