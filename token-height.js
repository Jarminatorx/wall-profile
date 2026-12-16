// token-height.js — eye height from the token's Z size (0.6.1).
//
// Foundry 14 tokens have a Z size (grid spaces, beside X and Y). Wall Height
// 7.0.8 works out a token's eye (Token#losHeight, read by every module in
// this family) from its X / Y size and ignores Z:
//   elevation + 0.89 (Wall Height's multiplier) × grid distance × max(X, Y) × scale
// With "Eye Height From Token Depth" (world, on by default) Z takes the place
// of max(X, Y), so a Z 2 token's eye is just under 10 ft, Z 0.5 about 2.2 ft.
// Only while Wall Height's automatic token height is on and the token has no
// Token Height of its own (Wall Height's own field still wins); with Wall
// Height's fixed default height instead, Z scales that height.
//
// Wall Height defines losHeight on Token.prototype as a fixed property, so it
// can't be wrapped. Each token gets its own losHeight that answers this way
// and otherwise asks Wall Height's, so Slow Doors, Penumbra and Wall Murals
// follow without any change of theirs.

import { log, setting } from "./const.js";
import { tokenHeight } from "./height-flags.js";

const WALL_HEIGHT_ID = "wall-height";

export function depthOn() {
  return setting("eyeFromDepth") !== false;
}

// The token's Z size in grid spaces, or null when it has none.
export function depthOf(doc) {
  const z = Number(doc?.depth);
  return Number.isFinite(z) && z > 0 ? z : null;
}

function findGetter(token) {
  for (let p = Object.getPrototypeOf(token); p; p = Object.getPrototypeOf(p)) {
    const g = Object.getOwnPropertyDescriptor(p, "losHeight")?.get;
    if (g) return g;
  }
  return null;
}

// The eye with Z, or Wall Height's when Z doesn't apply.
// baseGet: Wall Height's own losHeight getter (found once, when the token is adopted).
export function eyeWithDepth(token, baseGet = findGetter(token)) {
  const base = baseGet ? baseGet.call(token) : undefined;
  if (!depthOn()) return base;
  const doc = token?.document;
  const z = depthOf(doc);
  if (z === null || !doc) return base;
  if (tokenHeight(doc) !== null) return base;     // the token's own Token Height wins
  const WH = globalThis.WallHeight ?? {};
  let height;
  if (WH._autoLosHeight) {
    const multi = Number(WH._losHeightMulti) || 0.89;
    const distance = Number(globalThis.canvas?.scene?.dimensions?.distance) || 5;
    const scale = (Math.abs(doc.texture?.scaleX ?? 1) + Math.abs(doc.texture?.scaleY ?? 1)) / 2;
    height = multi * distance * z * scale;
  } else {
    const fixed = Number(WH._defaultTokenHeight);
    if (!Number.isFinite(fixed)) return base;
    height = fixed * z;
  }
  if (WH._isLevelsAutoCover && doc.flags?.levelsautocover?.ducking) height /= 3;
  return Number(doc.elevation ?? 0) + height;
}

// Give one token its own losHeight (an own property shadows Wall Height's).
export function adoptToken(token) {
  if (!token || Object.prototype.hasOwnProperty.call(token, "losHeight")) return false;
  const baseGet = findGetter(token);
  if (!baseGet) return false;   // no Wall Height: nothing to follow
  try {
    Object.defineProperty(token, "losHeight", { get() { return eyeWithDepth(this, baseGet); }, configurable: true });
    return true;
  } catch (err) { log(`eye height: ${err?.message ?? err}`); return false; }
}

// After the setting changes: every token's vision and light worked out again
// at its new eye (Wall Height keeps the eye on the sources' origins).
export function eyesChanged() {
  if (!globalThis.canvas?.ready) return;
  for (const token of canvas.tokens?.placeables ?? []) {
    const eye = token.losHeight;
    for (const src of [token.vision?.los?.origin, token.light?.shape?.origin]) {
      if (src) { src.b = eye; src.t = eye; }
    }
    try { token.initializeSources?.(); } catch { /* next refresh */ }
  }
  canvas.perception.update({ initializeVision: true, initializeLightSources: true, refreshVision: true, refreshLighting: true });
}

export function installTokenHeight() {
  if (!game.modules.get(WALL_HEIGHT_ID)?.active) return;
  Hooks.on("drawToken", adoptToken);
  Hooks.on("canvasReady", () => { for (const t of canvas.tokens?.placeables ?? []) adoptToken(t); });
  // A Z size change: Wall Height brings the sources up to date on the token's
  // update only if the eye changed, which it now does.
}
