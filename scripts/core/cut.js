// core/cut.js — a vision shape minus its shadow strips.

const CLIPPER_SCALE = 10;              // Clipper works in integers: 0.1 px

// Keep the part of flat polygon `flat` on one side of the line through o
// along (dx, dy): sign +1 keeps what lies counterclockwise of it (by atan2
// bearing), -1 clockwise. Sutherland-Hodgman, linear time.
function clipHalfPlane(flat, ox, oy, dx, dy, sign) {
  const out = [], n = flat.length;
  if (n < 6) return out;
  let px = flat[n - 2], py = flat[n - 1], ps = sign * (dx * (py - oy) - dy * (px - ox));
  for (let i = 0; i < n; i += 2) {
    const cx = flat[i], cy = flat[i + 1], cs = sign * (dx * (cy - oy) - dy * (cx - ox));
    if ((cs >= 0) !== (ps >= 0)) { const t = ps / (ps - cs); out.push(px + (cx - px) * t, py + (cy - py) * t); }
    if (cs >= 0) out.push(cx, cy);
    px = cx; py = cy; ps = cs;
  }
  return out;
}

const TAU = 2 * Math.PI;
const norm = a => ((a % TAU) + TAU) % TAU;

// The bearings a polygon covers from o: { s, w } (start, width); all round when it reaches round the eye.
// Every point counts: a strip seen from a lean point spreads wider about the token's centre than its wall.
function bearings(o, q) {
  const from = Math.atan2(q[1] - o.y, q[0] - o.x);
  let lo = 0, hi = 0, at = 0, last = from;
  for (let i = 2; i < q.length; i += 2) {
    const a = Math.atan2(q[i + 1] - o.y, q[i] - o.x);
    let d = norm(a - last); if (d > Math.PI) d -= TAU;
    at += d; last = a;
    lo = Math.min(lo, at); hi = Math.max(hi, at);
  }
  return hi - lo >= Math.PI ? { s: 0, w: TAU } : { s: norm(from + lo), w: hi - lo };
}
function overlaps(a, b) {
  for (const shift of [-TAU, 0, TAU]) if (a.s < b.s + shift + b.w && b.s + shift < a.s + a.w) return true;
  return false;
}

const SECTOR_OVERLAP = 1e-3;   // radians each sector reaches into its neighbours (no seams)

// `points` (flat [x, y, ...]) minus the quads: [{ outer, holes }] (flat
// point arrays), or null when nothing is cut (draw the shape as it is).
// With the eye `origin`, the shape is first split into sectors around it
// (linear clipping), so Clipper only ever sees a slice of a many-sided
// line of sight with the strips that reach into it; a jagged 3000-point
// shape in one Clipper call took 90 ms.
// A strip starting further from the eye than a slice of the shape reaches
// can't cut it (the wall is out of sight that way): skipped, which keeps
// Clipper's work to what the viewer actually looks at. C: ClipperLib.
export function cutPolygon(points, quads, origin, C) {
  quads = quads ?? [];
  if (!C || !quads.length || !(points?.length >= 6)) return null;
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (let i = 0; i < points.length; i += 2) { minX = Math.min(minX, points[i]); maxX = Math.max(maxX, points[i]); minY = Math.min(minY, points[i + 1]); maxY = Math.max(maxY, points[i + 1]); }
  const near = q => { let a = Infinity, b = -Infinity, c = Infinity, d = -Infinity; for (let i = 0; i < q.length; i += 2) { a = Math.min(a, q[i]); b = Math.max(b, q[i]); c = Math.min(c, q[i + 1]); d = Math.max(d, q[i + 1]); } return b >= minX && a <= maxX && d >= minY && c <= maxY; };
  const used = quads.filter(near);
  if (!used.length) return null;
  const pieces = [];
  if (!origin) { pieces.push(...difference(points, used, C)); return pieces; }
  const spans = used.map(q => bearings(origin, q));
  const K = Math.min(Math.max(Math.ceil(points.length / 2 / 40), 16), 128), width = TAU / K;
  for (let k = 0; k < K; k++) {
    const t0 = k * width - SECTOR_OVERLAP, t1 = (k + 1) * width + SECTOR_OVERLAP;
    let slice = clipHalfPlane(points, origin.x, origin.y, Math.cos(t0), Math.sin(t0), 1);
    slice = clipHalfPlane(slice, origin.x, origin.y, Math.cos(t1), Math.sin(t1), -1);
    if (slice.length < 6) continue;
    const sector = { s: norm(t0), w: t1 - t0 };
    let reach = 0;
    for (let i = 0; i < slice.length; i += 2) reach = Math.max(reach, Math.hypot(slice[i] - origin.x, slice[i + 1] - origin.y));
    const clips = used.filter((q, i) => !(q.near > reach + 1) && overlaps(spans[i], sector));
    // A line of sight is one stretch along each bearing, so a slice of it
    // from the eye is a simple polygon: with no strip in it, drawn as it is.
    if (!clips.length) { pieces.push({ outer: slice, holes: [] }); continue; }
    pieces.push(...difference(slice, clips, C));
  }
  return pieces;
}

// Clipper: subject minus clips (none: just cleaned up), as [{ outer, holes }].
function difference(subjectFlat, clipFlats, C) {
  const toPath = flat => { const p = []; for (let i = 0; i + 1 < flat.length; i += 2) p.push({ X: Math.round(flat[i] * CLIPPER_SCALE), Y: Math.round(flat[i + 1] * CLIPPER_SCALE) }); return p; };
  const c = new C.Clipper();
  c.AddPath(toPath(subjectFlat), C.PolyType.ptSubject, true);
  // All strips turned the same way round: under the non-zero rule two
  // overlapping strips with opposite turns cancel, and their overlap showed
  // as seen (where a house's walls meet, where a partition meets a side
  // wall).
  const clips = clipFlats.map(toPath);
  for (const path of clips) if (!C.Clipper.Orientation(path)) path.reverse();
  if (clips.length) c.AddPaths(clips, C.PolyType.ptClip, true);
  const tree = new C.PolyTree();
  const type = clipFlats.length ? C.ClipType.ctDifference : C.ClipType.ctUnion;
  if (!c.Execute(type, tree, C.PolyFillType.pftNonZero, C.PolyFillType.pftNonZero)) throw new Error("Clipper failed");
  const flat = path => path.flatMap(({ X, Y }) => [X / CLIPPER_SCALE, Y / CLIPPER_SCALE]);
  const out = [];
  const walk = node => {
    for (const outer of node.Childs()) {
      out.push({ outer: flat(outer.Contour()), holes: outer.Childs().map(h => flat(h.Contour())) });
      for (const hole of outer.Childs()) walk(hole);   // islands inside holes
    }
  };
  walk(tree);
  return out;
}
