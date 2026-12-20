// What the module reads from Foundry with no guard. Checked once at init, so a
// Foundry that lacks one is named in the console before a sweep fails on it.
const REQUIRED = [
  "foundry.canvas.placeables.regions.RegionMesh",
  "CONFIG.Canvas.visionSourceClass",
  "PIXI.Graphics",
  "PIXI.Sprite",
  "PIXI.Filter",
  "PIXI.Texture",
  "ClipperLib"
];

const present = path => path.split(".").reduce((value, key) => value?.[key], globalThis) !== undefined;

export function missingSurface() {
  return REQUIRED.filter(path => !present(path));
}
