// token-reveal.js — the art Wall Profile reveals for a token seen over a wall.
//
// A token seen over a wall while its centre sits in a shadow strip is shown
// by drawing its art's alpha into Foundry's vision mask, which Foundry then
// blurs. See-through spots inside the art (a face's eyes, a gap in armour)
// were left dark and widened by the blur into dark holes. Here each token
// image gets, once, a copy whose small enclosed holes are filled: a
// see-through pixel is a hole only if it can't reach the image's edge
// through other see-through pixels, and only holes up to MAX_HOLE_SHARE of
// the image are filled (a ring's middle stays open). Nothing outside the
// art's own outline changes, so there's never an outline around a token.

import { errorOnce } from "../host/const.js";

export const ALPHA_CUT = 128;          // below this, a pixel counts as see-through
export const MAX_HOLE_SHARE = 0.03;    // the largest hole filled, as a share of the image
const MAX_SIDE = 256;                  // the copy's longest side (px)

// Fill small enclosed holes in an alpha channel (Uint8Array, w × h), in place.
// Returns the number of pixels filled.
export function fillHoles(alpha, w, h, cut = ALPHA_CUT, maxShare = MAX_HOLE_SHARE) {
  const n = w * h, state = new Uint8Array(n);   // 0 unseen, 1 outside, 2 counted
  const stack = new Int32Array(n);
  const clear = i => alpha[i] < cut;
  let top = 0;
  const push = i => { if (state[i] === 0 && clear(i)) { state[i] = 1; stack[top++] = i; } };
  for (let x = 0; x < w; x++) { push(x); push((h - 1) * w + x); }
  for (let y = 0; y < h; y++) { push(y * w); push(y * w + w - 1); }
  const spread = mark => {
    while (top) {
      const i = stack[--top], x = i % w;
      for (const j of [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) {
        if (j < 0 || j >= n || state[j] !== 0 || !clear(j)) continue;
        state[j] = mark; stack[top++] = j; if (mark === 2) member.push(j);
      }
    }
  };
  let member = [];
  spread(1);                                     // everything see-through reachable from the edge
  const limit = maxShare * n;
  let filled = 0;
  for (let i = 0; i < n; i++) {
    if (state[i] !== 0 || !clear(i)) continue;
    member = [i]; state[i] = 2; stack[top++] = i;
    spread(2);
    if (member.length <= limit) { for (const j of member) alpha[j] = 255; filled += member.length; }
  }
  return filled;
}

const copies = new WeakMap();   // base texture -> { texture, sx, sy } | null

// The texture to reveal for this art, and how much to scale a sprite of it
// to stand where the original would.
export function revealTexture(texture) {
  const base = texture?.baseTexture;
  if (!base) return { texture, sx: 1, sy: 1 };
  if (!copies.has(base)) {
    let made = null;
    try { made = makeCopy(texture); }
    catch (err) { errorOnce("token-reveal.copy", "a token's art can't be read (a picture from another site?); it is revealed with its see-through spots", err); }
    copies.set(base, made);
  }
  return copies.get(base) ?? { texture, sx: 1, sy: 1 };
}

function makeCopy(texture) {
  const src = texture.baseTexture?.resource?.source;
  const P = globalThis.PIXI;
  if (!src || !P?.Texture || typeof document === "undefined") return null;
  if (globalThis.HTMLVideoElement && src instanceof HTMLVideoElement) return null;   // video: as it is
  const f = texture.frame ?? { x: 0, y: 0, width: texture.width, height: texture.height };
  if (!(f.width > 0 && f.height > 0)) return null;
  const k = Math.min(1, MAX_SIDE / Math.max(f.width, f.height));
  const w = Math.max(1, Math.round(f.width * k)), h = Math.max(1, Math.round(f.height * k));
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  const ctx = c.getContext("2d", { willReadFrequently: true });
  ctx.drawImage(src, f.x, f.y, f.width, f.height, 0, 0, w, h);
  const img = ctx.getImageData(0, 0, w, h), px = img.data;
  const alpha = new Uint8Array(w * h);
  for (let i = 0; i < alpha.length; i++) alpha[i] = px[i * 4 + 3];
  if (!fillHoles(alpha, w, h)) return null;      // nothing to fill: the original
  for (let i = 0; i < alpha.length; i++) px[i * 4 + 3] = alpha[i];
  ctx.putImageData(img, 0, 0);
  return { texture: P.Texture.from(c), sx: texture.width / w, sy: texture.height / h };
}
