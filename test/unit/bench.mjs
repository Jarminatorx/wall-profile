// Speed check (not a test): see-under on big scenes. npm run bench
// Random walls over an 8000 px square, a share of them raised (bottom 8-12,
// top 20-30), token eyes at 14 (inside those bands, so every raised wall in
// view is pushed). One sight sweep per viewer position, as Foundry runs when
// a token moves. Reports the time our step adds per sweep (the push plus the
// crossings worked out again), next to Foundry's own crossing pass over the
// same sweep as a yardstick.
import { Edge, Token, wall, wallEdge, sweep } from "./stubs.mjs";
const { seeUnder } = await import("../../scripts/vision/see-under.js");

let rnd = 7; const R = () => (rnd = (rnd * 16807) % 2147483647) / 2147483647;
function scene(nWalls, raisedShare) {
  const edges = [];
  for (let i = 0; i < nWalls; i++) {
    const x = R() * 8000, y = R() * 8000, a = R() * Math.PI, L = 50 + R() * 250;
    const raised = R() < raisedShare;
    const w = wall(`w${i}`, raised ? 8 + R() * 4 : null, raised ? 20 + R() * 10 : null);
    edges.push(wallEdge(w, x, y, x + Math.cos(a) * L, y + Math.sin(a) * L));
  }
  return edges;
}
const avg = (fn, n) => { const t0 = performance.now(); for (let i = 0; i < n; i++) fn(i); return (performance.now() - t0) / n; };

const cases = [
  ["3000 walls, 2% raised, unlimited sight", 3000, 0.02, null],
  ["3000 walls, 10% raised, unlimited sight", 3000, 0.10, null],
  ["3000 walls, 10% raised, 60 ft sight (1200 px box)", 3000, 0.10, 1200],
  ["6000 walls, 30% raised, unlimited sight", 6000, 0.30, null]
];
for (const [label, nWalls, share, size] of cases) {
  const edges = scene(nWalls, share);
  const origins = Array.from({ length: 40 }, () => ({ x: 600 + R() * 6800, y: 600 + R() * 6800 }));
  const boxOf = o => size ? { x: o.x - size / 2, y: o.y - size / 2, width: size, height: size } : { x: 0, y: 0, width: 8000, height: 8000 };
  const inBox = (o, e) => { const b = boxOf(o); return Math.max(e.a.x, e.b.x) >= b.x && Math.min(e.a.x, e.b.x) <= b.x + b.width && Math.max(e.a.y, e.b.y) >= b.y && Math.min(e.a.y, e.b.y) <= b.y + b.height; };
  const polys = origins.map(o => sweep(o, new Token(14), edges.filter(e => inBox(o, e)), { box: boxOf(o) }));
  const fresh = () => polys.map(p => ({ ...p, edges: new Set([...p.edges].map(e => e.clone())) }));
  for (let w = 0; w < 2; w++) { const b = fresh(); b.forEach(p => seeUnder(p)); }    // warm up
  let moved = 0; const ours = fresh(), core = fresh();
  const ms = avg(i => { moved += seeUnder(ours[i]); }, ours.length);
  const coreMs = avg(i => Edge.identifyEdgeIntersections(core[i].edges, "L1"), core.length);
  const n = Math.round(polys.reduce((s, p) => s + p.edges.size, 0) / polys.length);
  console.log(`${label}: ~${n} edges per sweep, ~${Math.round(moved / ours.length)} pushed: see-under ${ms.toFixed(2)} ms (Foundry's crossing pass on that sweep ${coreMs.toFixed(2)} ms)`);
}

// --- (2) strips: per viewer, once each time its line of sight is recomputed
// (cached on it). The low walls in view, their strips, and the vision shape
// minus the strips (Clipper; Foundry ships the same ClipperLib).
import { createRequire } from "node:module";
globalThis.ClipperLib = createRequire(import.meta.url)("clipper-lib");
const S = await import("../../scripts/vision/shadow-strips.js");
const { K } = await import("./cutting.mjs");
const Q = await import("../../scripts/vision/quality.js");
for (const [label, nWalls, lowShare, size, jagged] of [
  ["3000 walls, 10% low (3 ft), unlimited sight, stepped shape", 3000, 0.1, null, false],
  ["3000 walls, 30% low (3 ft), unlimited sight, stepped shape", 3000, 0.3, null, false],
  ["3000 walls, 30% low, 60 ft sight, stepped shape", 3000, 0.3, 1200, false],
  ["3000 walls, 30% low (3 ft), unlimited sight, jagged shape (worst case)", 3000, 0.3, null, true],
  ["3000 walls, 30% low, 60 ft sight, jagged shape (worst case)", 3000, 0.3, 1200, true]
]) {
  const edges = [];
  for (let i = 0; i < nWalls; i++) {
    const x = R() * 8000, y = R() * 8000, a = R() * Math.PI, L = 50 + R() * 250;
    edges.push(wallEdge(wall(`s${i}`, null, R() < lowShare ? 3 : null), x, y, x + Math.cos(a) * L, y + Math.sin(a) * L));
  }
  const runs = Array.from({ length: 20 }, () => {
    const o = { x: 600 + R() * 6800, y: 600 + R() * 6800 };
    const b = size ? { x: o.x - size / 2, y: o.y - size / 2, width: size, height: size } : { x: 0, y: 0, width: 8000, height: 8000 };
    const inB = e => Math.max(e.a.x, e.b.x) >= b.x && Math.min(e.a.x, e.b.x) <= b.x + b.width && Math.max(e.a.y, e.b.y) >= b.y && Math.min(e.a.y, e.b.y) <= b.y + b.height;
    // A many-sided vision shape: 720 points around the eye, jagged (every
    // point at a random distance: worst case) or in steps like walls cut it.
    const r = Math.min(b.width, b.height) / 2, pts = [];
    let step = 1;
    for (let k = 0; k < 720; k++) {
      if (k % 12 === 0) step = 0.5 + 0.5 * R();
      const f = jagged ? 0.6 + 0.4 * R() : step, t = k / 720 * 2 * Math.PI;
      pts.push(o.x + Math.cos(t) * r * f, o.y + Math.sin(t) * r * f);
    }
    return { object: new Token(6), los: { origin: o, getBounds: () => b, level: { edges: { getEdges: () => new Set(edges.filter(inB)) } } }, shape: { points: pts } };
  });
  for (const run of runs.slice(0, 3)) K.cutPolygon(run.shape.points, K.stripQuads(S.sourceInfo({ ...run, los: { ...run.los } })), run.los.origin);   // warm up
  const line = [];
  for (const [level, { tolerance, minStrip }] of Object.entries(Q.QUALITY)) {
    let strips = 0, t = 0;
    for (const run of runs) {
      const t0 = performance.now();
      const q = K.stripQuads(S.sourceInfo({ ...run, los: { ...run.los } }), minStrip); strips += q.length;
      K.cutPolygon(Q.simplify(run.shape.points, tolerance), q, run.los.origin);
      t += performance.now() - t0;
    }
    line.push(`${level} ${(t / runs.length).toFixed(1)} ms (${Math.round(strips / runs.length)} strips)`);
  }
  console.log(`${label}: ${line.join(", ")} per line-of-sight change`);
}
