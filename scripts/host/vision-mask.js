// host/vision-mask.js — sprites drawn sharp into Foundry's vision mask.
//
// Foundry blurs its whole vision mask as it renders it (AlphaBlurFilter), which eats into anything thin: a token's art lost
// its lines and its edges. These sprites are left out of that pass and drawn into the mask right after it. Wall Murals
// draws its eye shadow the same way; hooked first, ours comes before it, so a mural still hides its part of a token.

import { restoreTargetAfter } from "../../node_modules/panel-kit/foundry/render.js";
import { errorOnce } from "./log.js";

// Writes the mask's red from the art's alpha. Doubled: at its own half-clear edge pixels the art, faint already, would be
// dimmed a second time into a dark rim.
export const ALPHA_TO_RED = `varying vec2 vTextureCoord;
uniform sampler2D uSampler;
void main(void) {
  float a = min(1.0, 2.0 * texture2D(uSampler, vTextureCoord).a);
  gl_FragColor = vec4(a, 0.0, 0.0, a);
}`;

const QUAD_VERTEX = `attribute vec2 aVertexPosition;
attribute vec2 aTextureCoord;
uniform mat3 projectionMatrix;
varying vec2 vTextureCoord;
void main(void) {
  vTextureCoord = aTextureCoord;
  gl_Position = vec4((projectionMatrix * vec3(aVertexPosition, 1.0)).xy, 0.0, 1.0);
}`;

const reachesOurs = new WeakSet();   // mask render functions that are ours, or have been seen to call ours
let sprites = [];
let draws = 0;
let broken = false;

let quad = null;

function quadMesh() {
  if (quad) return quad;
  const geometry = new PIXI.Geometry()
    .addAttribute("aVertexPosition", new PIXI.Buffer(new Float32Array(8), false), 2)
    .addAttribute("aTextureCoord", new PIXI.Buffer(new Float32Array(8), false), 2)
    .addIndex([0, 1, 2, 0, 2, 3]);
  return quad = new PIXI.Mesh(geometry, PIXI.Shader.from(QUAD_VERTEX, ALPHA_TO_RED, { uSampler: PIXI.Texture.EMPTY }));
}

function fill(buffer, values) {
  buffer.data.set(values);
  buffer.update();
}

// Drawn as plain quads: Foundry renders the mask while a filter of its own is under way, and PIXI sends a filtered
// sprite's result to that one's target, not to the one bound here.
function drawSharp(renderer, target) {
  renderer.batch.flush();
  restoreTargetAfter(renderer, () => {
    renderer.renderTexture.bind(target);
    const mesh = quadMesh();
    for (const sprite of sprites) {
      if (sprite.destroyed) continue;
      sprite.calculateVertices();
      fill(mesh.geometry.getBuffer("aVertexPosition"), sprite.vertexData);
      fill(mesh.geometry.getBuffer("aTextureCoord"), sprite.texture._uvs.uvsFloat32);
      mesh.shader.uniforms.uSampler = sprite.texture;
      mesh.render(renderer);
    }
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
