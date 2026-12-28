// host/vision-mask.js — sprites drawn sharp into Foundry's vision mask.
//
// Foundry blurs its whole vision mask as it renders it (AlphaBlurFilter), which eats into anything thin: a token's art lost
// its lines and its edges. These sprites are left out of that pass and drawn into the mask right after it. Wall Murals
// draws its eye shadow the same way; hooked first, ours comes before it, so a mural still hides its part of a token.

import { restoreTargetAfter } from "../../node_modules/panel-kit/foundry/render.js";
import { errorOnce } from "./log.js";

const reachesOurs = new WeakSet();   // mask render functions that are ours, or have been seen to call ours
let sprites = [];
let draws = 0;
let broken = false;

function drawSharp(renderer, target) {
  renderer.batch.flush();
  restoreTargetAfter(renderer, () => {
    renderer.renderTexture.bind(target);
    for (const sprite of sprites) {
      if (sprite.destroyed) continue;
      for (const filter of sprite.filters ?? []) filter.resolution = target.resolution;
      sprite.renderable = true;
      try { sprite.render(renderer); }
      finally { sprite.renderable = false; }
    }
    renderer.batch.flush();
  });
}

// Back to the blurred pass: a token that is seen must show, however it looks.
function giveUp(mask, err) {
  broken = true;
  errorOnce("vision-mask.draw", "tokens over a low wall can't be drawn sharp; Foundry's blur softens them", err);
  for (const sprite of sprites) if (!sprite.destroyed) sprite.renderable = true;
  mask.renderDirty = true;
  canvas.perception?.update({ refreshVision: true });   // places them anew, for the blurred pass
}

// Whether sprites can be drawn sharp. Another module may wrap the mask's render over ours, or put back one from before it.
export function hookVisionMask() {
  const mask = canvas.masks?.vision;
  if (broken || typeof mask?.render !== "function") return false;
  if (reachesOurs.has(mask.render)) return true;
  const inner = mask.render;
  const render = function (renderer, ...rest) {
    reachesOurs.add(this.render);
    const before = draws;
    const redraws = this.renderable && (this.autoRender || this.renderDirty);
    const out = inner.call(this, renderer, ...rest);
    if (!redraws || !this.renderTexture || !sprites.length || broken || draws !== before) return out;
    draws++;
    try { drawSharp(renderer, this.renderTexture); }
    catch (err) { giveUp(this, err); }
    return out;
  };
  reachesOurs.add(render);
  mask.render = render;
  return true;
}

// The sprites, each in Foundry's vision already (so placed as the mask is), to draw sharp until the next call.
export function drawSharpInMask(list) {
  sprites = list;
  for (const sprite of list) sprite.renderable = false;
}
