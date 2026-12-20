// host/lib-wrapper.js — the only file that touches libWrapper's global
// (required in module.json, so always present).

import { MODULE_ID } from "./const.js";
import { errorOnce } from "./log.js";

// Returns whether the wrapper was registered; a target this Foundry version lacks is logged.
export function wrap(target, fn, type = "WRAPPER", options = {}) {
  try { globalThis.libWrapper.register(MODULE_ID, target, fn, type, options); return true; }
  catch (err) { errorOnce(`lib-wrapper.${target}`, `${target} can't be wrapped in this Foundry version; that part of Wall Profile is off`, err); return false; }
}
