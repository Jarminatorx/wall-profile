// const.js — module id, settings access and the debug log, shared by every file.

export const MODULE_ID = "wall-profile";

let bypass = false;
// Benchmarks: off on this client only, nothing saved.
export function setBypass(on) { bypass = !!on; }

// The world switch (on by default). Before settings exist (or in tests
// without them) the module counts as on.
export function isEnabled() {
  if (bypass) return false;
  return setting("enabled") !== false;
}

export function debugOn() {
  return setting("debug") === true;
}

// Settings are read in hot paths (every low wall, every eye-height read
// while a token moves), and Foundry's settings store is slow to ask, so once
// the module is running each value is kept until a setting changes
// (cleared from every setting's onChange and on Foundry's setting hooks).
// undefined when it can't be read (before init, or in tests).
const settingsCache = new Map();
let caching = false;
export function setting(key) {
  if (caching && settingsCache.has(key)) return settingsCache.get(key);
  let v;
  try { v = game.settings.get(MODULE_ID, key); } catch { v = undefined; }
  if (caching) settingsCache.set(key, v);
  return v;
}
export function clearSettingsCache() { settingsCache.clear(); }
export function startSettingsCache() {
  if (caching) return;
  caching = true;
  for (const hook of ["clientSettingChanged", "updateSetting", "createSetting", "deleteSetting"]) Hooks.on(hook, clearSettingsCache);
}

// Debug trace of a set that changes frame to frame (strips, pushed walls):
// only what's new, gone or different since the last one logged under `key`,
// so the frames around a door click stay readable. entries: Map id -> text.
const lastTrace = new Map();
export function traceChanges(key, entries) {
  const before = lastTrace.get(key) ?? new Map();
  lastTrace.set(key, entries);
  const added = [], removed = [], changed = [];
  for (const [id, text] of entries) {
    if (!before.has(id)) added.push(`${id} ${text}`);
    else if (before.get(id) !== text) changed.push(`${id} ${before.get(id)} -> ${text}`);
  }
  for (const [id, text] of before) if (!entries.has(id)) removed.push(`${id} ${text}`);
  const same = entries.size - added.length - changed.length;
  if (!before.size && entries.size) return `${entries.size} (first: not listed)`;
  if (!added.length && !removed.length && !changed.length) return `no change (${same})`;
  return [added.length && `+[${added.join("; ")}]`, removed.length && `-[${removed.join("; ")}]`, changed.length && `~[${changed.join("; ")}]`, `${same} same`].filter(Boolean).join(" ");
}

// A failure, reported whatever the debug setting: console.error once per
// key, since most paths that report through here run for every wall or
// token in every frame.
const reported = new Set();
export function errorOnce(key, message, err) {
  if (reported.has(key)) return;
  reported.add(key);
  console.error(`${MODULE_ID} | ${message}`, err);
}

// Plain copy-pasteable strings, silent unless this client's debug is on.
export function log(message) {
  if (debugOn()) console.log(`${MODULE_ID} | ${message}`);
}
