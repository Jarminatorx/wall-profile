// settings.js — every setting, registered from one table in this order (the
// order Game Settings lists them). Names and hints come from
// WALLPROFILE.Settings.<Key>, choices from WALLPROFILE.Settings.<Key>.<Choice>.
// `refresh` names what a change needs redrawn; the entry file maps it to code.
// `hook` is called with the new value, for modules that keep their own copy.

import { MODULE_ID } from "./const.js";

export const DEFAULT_INSET = 0.5;
export const DEFAULT_RANGE = 20;

export const SETTINGS = {
  enabled: { scope: "world", type: Boolean, default: true, refresh: "sight" },
  debug: { scope: "client", type: Boolean, default: false },
  quality: { scope: "client", type: String, default: "high", choices: ["high", "medium", "low"], refresh: "redraw" },
  outlines: { scope: "client", type: String, default: "off", choices: ["off", "controlled", "all"], refresh: "overlay" },
  liveWallPoints: { scope: "client", type: Boolean, default: true },
  applyImmediately: { scope: "client", type: Boolean, default: true },
  scrollHeights: { scope: "client", type: Boolean, default: true },
  lean: { scope: "world", type: Boolean, default: true, refresh: "sight" },
  leanInset: { scope: "world", type: Number, default: DEFAULT_INSET, refresh: "sight" },
  leanRange: { scope: "world", type: Number, default: DEFAULT_RANGE, refresh: "sight" },
  eyeFromDepth: { scope: "world", type: Boolean, default: true, refresh: "all" },
  wallLabels: { scope: "world", type: Boolean, default: true, refresh: "walls" },
  defaultWallHeight: { scope: "world", type: Number, default: 0, refresh: "all", hook: "wallProfile.defaultWallHeightChanged" },
  autoTokenHeight: { scope: "world", type: Boolean, default: true, refresh: "all" },
  defaultTokenHeight: { scope: "world", type: Number, default: 6, refresh: "all" },
  tokenHeightMultiplier: { scope: "world", type: Number, default: 0.89, range: { min: 0.1, max: 2, step: 0.01 }, refresh: "all" },
  advancedLighting: { scope: "world", type: Boolean, default: true, refresh: "all" }
};

let bypass = false;
// Benchmarks: off on this client only, nothing saved.
export function setBypass(on) { bypass = !!on; }

// The world switch (on by default).
export function sightEffectsOn() {
  return !bypass && setting("enabled");
}

export function debugOn() {
  return setting("debug") === true;
}

// Settings are read in hot paths (every low wall, every eye-height read
// while a token moves), and Foundry's settings store is slow to ask, so once
// the module is running each value is kept until a setting changes
// (cleared from every setting's onChange and on Foundry's setting hooks).
const settingsCache = new Map();
let caching = false;
export function setting(key) {
  if (caching && settingsCache.has(key)) return settingsCache.get(key);
  const v = game.settings.get(MODULE_ID, key);
  if (caching) settingsCache.set(key, v);
  return v;
}
export function clearSettingsCache() { settingsCache.clear(); }
export function startSettingsCache() {
  if (caching) return;
  caching = true;
  for (const hook of ["clientSettingChanged", "updateSetting", "createSetting", "deleteSetting"]) Hooks.on(hook, clearSettingsCache);
}

const capital = s => s[0].toUpperCase() + s.slice(1);

// refreshers: { [refresh]: () => void }. Every change clears the settings cache first.
export function registerSettings(refreshers) {
  for (const [key, { refresh, hook, choices, ...config }] of Object.entries(SETTINGS)) {
    const label = `WALLPROFILE.Settings.${capital(key)}`;
    game.settings.register(MODULE_ID, key, {
      name: `${label}.Name`,
      hint: `${label}.Hint`,
      config: true,
      ...config,
      ...(choices && { choices: Object.fromEntries(choices.map(c => [c, `${label}.${capital(c)}`])) }),
      onChange: value => {
        clearSettingsCache();
        if (refresh) refreshers[refresh]();
        if (hook) Hooks.callAll(hook, value);
      }
    });
  }
}
