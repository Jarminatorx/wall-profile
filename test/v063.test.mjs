// 0.6.3: filled holes in the revealed art; wall numbers after a height change on another layer.
import { ok, done, mods } from "./stubs.mjs";
const R = await import("../token-reveal.js");
const W = await import("../compat/wall-height.js");

// A 12 × 12 image: a solid disc-ish block with two 2-px "eyes", an open notch
// from the edge, and a big enclosed space.
function img(rows) { const h = rows.length, w = rows[0].length, a = new Uint8Array(w * h); rows.forEach((r, y) => [...r].forEach((c, x) => a[y * w + x] = c === "#" ? 255 : 0)); return { a, w, h }; }
let t = img([
  "............",
  "..########..",
  ".##########.",
  ".##..##..##.",
  ".##..##..##.",
  ".##########.",
  ".#####.####.",
  ".#####.####.",
  "..####.###..",
  "...###.##...",
  "............",
  "............"]);
let n = R.fillHoles(t.a, t.w, t.h, 128, 0.05);
ok(n === 8 && t.a[3 * 12 + 3] === 255 && t.a[4 * 12 + 8] === 255, "the two enclosed eyes are filled (8 px)");
ok(t.a[6 * 12 + 6] === 0 && t.a[9 * 12 + 6] === 0, "an open notch reaching the edge stays see-through");
ok(t.a[0] === 0 && t.a[11 * 12 + 11] === 0, "outside the outline: unchanged");

t = img([
  "##########",
  "#........#",
  "#........#",
  "#........#",
  "#........#",
  "##########"]);
ok(R.fillHoles(t.a, t.w, t.h, 128, 0.05) === 0 && t.a[2 * 10 + 4] === 0, "a big enclosed space (a ring's middle) stays open");

const semi = new Uint8Array([255, 255, 255, 255, 60, 255, 255, 255, 255]);
ok(R.fillHoles(semi, 3, 3, 128, 0.5) === 1 && semi[4] === 255, "a faint pixel inside counts as a hole");
ok(R.revealTexture(null).sx === 1, "no texture: as it is");

// Wall numbers
mods.set("wall-height", { active: true });
let refreshed = 0;
const wall = { line: { children: [{ name: "wall-height-text" }] }, refresh() { refreshed++; } };
const doc = { object: wall };
canvas.walls = { active: false };
ok(W.refreshLabelAfter(doc, { flags: { "wall-profile": { top: 5 } } }) === true && refreshed === 1, "tokens layer, a height changed: numbers redrawn");
ok(W.refreshLabelAfter(doc, { "flags.wall-profile.bottom": 2 }) === true, "dotted keys too");
ok(W.refreshLabelAfter(doc, { door: 1 }) === false, "other changes: left alone");
canvas.walls.active = true;
ok(W.refreshLabelAfter(doc, { flags: { "wall-profile": { top: 5 } } }) === false, "walls layer: Wall Height does it");
canvas.walls.active = false;
ok(W.refreshLabelAfter({ object: { line: { children: [] }, refresh() { refreshed++; } } }, { flags: { "wall-profile": { top: 1 } } }) === false, "no label shown: nothing to redraw");
done();
