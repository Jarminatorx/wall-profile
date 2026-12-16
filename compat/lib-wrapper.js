// compat/lib-wrapper.js — the only file that touches libWrapper's global
// (required in module.json, so always present).

import { MODULE_ID, log } from "../const.js";

// Returns whether the wrapper was registered; a target this Foundry version lacks is logged.
export function wrap(target, fn, type = "WRAPPER", options = {}) {
  try { globalThis.libWrapper.register(MODULE_ID, target, fn, type, options); return true; }
  catch (err) { log(`no ${target} to wrap: ${err?.message ?? err}`); return false; }
}
