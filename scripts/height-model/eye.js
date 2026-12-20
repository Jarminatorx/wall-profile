// height-model/eye.js — a token's eye, and the heights a source's sweep starts and ends at.

import { moduleActive } from "../host/const.js";
import { settingOr } from "../host/settings.js";
import { tokenHeight, lightRangeTop } from "../host/height-flags.js";

export function isToken(object) {
  return object instanceof foundry.canvas.placeables.Token;
}

// A token's Z size in grid spaces, or null when it has none.
export function depthOf(doc) {
  const z = Number(doc?.depth);
  return Number.isFinite(z) && z > 0 ? z : null;
}

// The eye height of a token document. A Token Height of its own wins;
// otherwise multiplier × grid distance × size × scale (automatic) or the
// default height × Z. Size is the Z size with Eye Height From Token Depth on,
// else the larger of X and Y.
export function eyeHeight(doc, { auto, multiplier, defaultHeight, fromDepth, distance, ducking }) {
  let height = tokenHeight(doc);
  if (height === null) {
    const z = fromDepth ? depthOf(doc) : null;
    if (auto) {
      const size = z ?? Math.max(Number(doc.width ?? 1), Number(doc.height ?? 1));
      const scale = (Math.abs(doc.texture?.scaleX ?? 1) + Math.abs(doc.texture?.scaleY ?? 1)) / 2;
      height = multiplier * distance * size * scale;
    } else height = defaultHeight * (z ?? 1);
  }
  if (ducking && doc.flags?.levelsautocover?.ducking) height /= 3;
  return Number(doc.elevation ?? 0) + height;
}

// A token's eye (a Token placeable or TokenDocument), at the current settings.
export function eye(token) {
  return eyeHeight(token?.document ?? token ?? {}, {
    auto: settingOr("autoTokenHeight"),
    multiplier: settingOr("tokenHeightMultiplier"),
    defaultHeight: settingOr("defaultTokenHeight"),
    fromDepth: settingOr("eyeFromDepth"),
    distance: Number(globalThis.canvas?.scene?.dimensions?.distance) || 5,
    ducking: moduleActive("levelsautocover")
  });
}

// { bottom, top } of a light, sound or token: where its sweep starts and ends.
export function sourceBounds(docOrObject) {
  const d = docOrObject?.document ?? docOrObject ?? {};
  if (d.documentName === "Token") return { bottom: Number(d.elevation ?? 0), top: eye(d) };
  return { bottom: d.elevation ?? -Infinity, top: lightRangeTop(d) ?? d.elevation ?? Infinity };
}
