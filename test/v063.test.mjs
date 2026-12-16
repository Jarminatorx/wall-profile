// 0.6.3: filled holes in the revealed art.
import { ok, done } from "./stubs.mjs";
const R = await import("../token-reveal.js");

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

done();
