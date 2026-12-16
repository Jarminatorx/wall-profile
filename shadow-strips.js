// shadow-strips.js — (2) Shadow strips behind walls lower than the eye.
//
// Wall Height lets an eye above a wall's top see over it, at every distance.
// Really, the floor just behind a low wall is hidden: out to where the line
// of sight over its top comes down to the floor, k = (eye - floor) /
// (eye - top) times the wall's distance (from where the line under its
// bottom lands, for a raised wall). Foundry's line-of-sight polygon can't
// hold a hidden band with visible floor beyond it, so edges stay as they are
// and the strips are cut out of what each viewer's vision draws:
//
// Hook: libWrapper WRAPPER on CanvasVisibility#refreshVisibility (V14
// 14.367). That draws, per vision source, vision.sight.drawShape(source.shape)
// and vision.light.mask.drawShape(source.light) inside one fill; fog then
// commits canvas.visibility.vision. While it runs, those two Graphics draw
// each viewer's own shape minus its strips (Clipper difference, holes), so a
// strip looks like Foundry's fog (dimmed if explored, dark if not), is never
// recorded as explored, and another viewer who sees that floor still does.
// Anything unexpected draws the shape as it was: plain Wall Height.
//
// Tokens in a strip (DetectionMode#_testLOS WRAPPER): hidden unless their
// top (Wall Height's losHeight) rises above the line of sight over the wall,
// or their feet are below the line under a raised wall. Not registered when
// Alternative Token Visibility is active: it decides token visibility.

import { isEnabled, log, debugOn, traceChanges } from "./const.js";
import * as wallHeight from "./compat/wall-height.js";
import { getWallBounds } from "./wall-bounds.js";
import { floorAt } from "./floor.js";
import { isPlainWall, blocksSightFrom } from "./see-under.js";
import * as slowDoors from "./compat/slow-doors.js";
import * as murals from "./compat/murals.js";
import { leanReach, eyeLeanPoint, vantageFor } from "./lean.js";
import { revealTexture } from "./token-reveal.js";
import { quality, simplify, QUALITY } from "./quality.js";
import { EPS, shadowBand, stripQuad, segmentDistance, farthestCorner, hiddenBehind } from "./geometry.js";

const CLIPPER_SCALE = 10;              // Clipper works in integers: 0.1 px
const infoByLos = new WeakMap();       // a source's los polygon -> its low walls (recomputed with the los)
const cutByShape = new WeakMap();      // a drawn shape -> { info, quality, pieces } (pieces null: draw as is)

// Slow Doors' pieces move without the walls changing: every
// "slowDoors.edgesChanged" makes the strips worked out before it stale.
let doorGeneration = 0;
export function doorsMoved() {
  doorGeneration++;
}

function tokenOf(visionSource) {
  const object = visionSource?.object;
  const TokenCls = globalThis.foundry?.canvas?.placeables?.Token;
  if (!object || (TokenCls && !(object instanceof TokenCls))) return null;
  return object;
}

// Whether a one-way wall lets this eye's sight through (core's
// _testEdgeInclusion rule, V14 14.367): then it hides nothing from it, low
// or raised. Collinear with the eye: nothing either.
function facesAway(edge, o, mode) {
  if (typeof edge.orientPoint !== "function") return false;
  const side = edge.orientPoint(o);
  if (!side) return true;
  if (!edge.direction) return false;
  const edm = globalThis.CONST?.EDGE_DIRECTION_MODES ?? { NORMAL: 0, REVERSED: 1, BOTH: 2 };
  if (mode === edm.BOTH) return false;
  return ((mode ?? edm.NORMAL) === edm.NORMAL) === (side === edge.direction);
}

// Which of these doors Wall Murals covers for this viewer right now: kept
// with the cached strips, so murals' eye shadow switching on or off redoes them.
function coveredKey(doorIds, visionSource) {
  let key = "";
  for (const id of doorIds ?? []) if (murals.coversDoorSight(id, visionSource)) key += `${id};`;
  return key;
}

// The low walls a vision source looks over: { o, eye, walls: [{ a, b, bottom,
// top, floor, kNear, kFar }], overhead, reach }, or null when strips don't
// apply. `overhead`: walls raised above the eye, for the token test.
export function sourceInfo(visionSource) {
  if (!isEnabled() || !wallHeight.heightsApply()) return null;
  const token = tokenOf(visionSource);
  const los = visionSource?.los;
  // The eye this line of sight was swept with (see-under records it on the
  // polygon), so strips and the see-under push on one line of sight always
  // agree; the token's live losHeight only when the sweep didn't record one.
  const eye = Number.isFinite(los?.wpEye) ? los.wpEye : wallHeight.eyeOf(token);
  if (eye === null || !los) return null;
  const cached = infoByLos.get(los);
  if (cached && cached.eye === eye && cached.doors === doorGeneration
      && cached.covered === coveredKey(cached.doorIds, visionSource)) return cached;
  const o = los.origin ?? { x: visionSource.x ?? visionSource.data?.x, y: visionSource.y ?? visionSource.data?.y };
  const bounds = typeof los.getBounds === "function" ? los.getBounds() : null;
  const walls = [];
  const collection = los.level?.edges ?? globalThis.canvas?.edges;
  let candidates = [];
  try {
    candidates = bounds && typeof collection?.getEdges === "function"
      ? collection.getEdges(bounds, { includeInnerBounds: false, includeOuterBounds: false })
      : collection?.values?.() ?? [];
  } catch (err) { log(`strips: no edges for ${token.id}: ${err?.message ?? err}`); }
  const overhead = [];
  const lean = leanReach(token);   // px the token can lean (lean.js)
  const leanWalls = [];            // walls with no strip of ours that still count for the lean
  const doorIds = new Set(), covered = [];
  const mode = los.config?.edgeDirectionMode;
  for (const e of candidates) {
    // A Slow Doors piece or lintel: its band is on the edge; otherwise a
    // wall like any other. See-under and its inclusion in the sweep are
    // Slow Doors' own (an eye inside its band: Slow Doors blocks it).
    const piece = slowDoors.pieceBounds(e);
    if (piece) {
      // A door Wall Murals shadows for this viewer: hidden by murals, not twice.
      const doorId = slowDoors.doorWallId(e);
      if (doorId) {
        doorIds.add(doorId);
        if (murals.coversDoorSight(doorId, visionSource)) continue;
      }
      if (!blocksSightFrom(e, o, los.config?.externalRadius ?? 0) || facesAway(e, o, mode)) continue;
      const seg = { id: e.id, a: { x: e.a.x, y: e.a.y }, b: { x: e.b.x, y: e.b.y }, bottom: piece.bottom, top: piece.top, piece: true, lintel: piece.lintel };
      if (Number.isFinite(piece.bottom) && piece.bottom - eye > EPS) { overhead.push(seg); continue; }   // raised above the eye: token test only
      if (!Number.isFinite(piece.top)) continue;
      // The ground behind it: the level's floor, as for walls. (A lintel's
      // own floor is the doorway's sill; when the doorway is raised, the
      // lintel below it hides the floor up to the sill.)
      const floor = floorAt({ edge: e, origin: o, source: visionSource });
      const band = shadowBand(eye, floor, piece.bottom, piece.top);   // only for an eye above its top
      if (band) walls.push({ ...seg, floor, ...band });
      continue;
    }
    if (!isPlainWall(e, o, los.config?.externalRadius ?? 0) || facesAway(e, o, mode)) {
      // A mural wall below the eye: no strip of Wall Profile's, but it counts for the lean.
      const wallId = e.object?.id;
      if (wallId && lean > 0 && murals.castsEyeShadow(wallId)) {
        const { top } = getWallBounds(e.object);
        if (Number.isFinite(top) && top < eye) leanWalls.push({ a: { x: e.a.x, y: e.a.y }, b: { x: e.b.x, y: e.b.y } });
      }
      continue;
    }
    const { bottom, top } = getWallBounds(e.object);
    // Raised above the eye: Wall Height lets sight pass under it, but
    // something floating behind it can still be wholly hidden (token test only).
    if (Number.isFinite(bottom) && bottom - eye > EPS) { overhead.push({ id: e.id, a: { x: e.a.x, y: e.a.y }, b: { x: e.b.x, y: e.b.y }, bottom, top }); continue; }
    if (!Number.isFinite(top)) continue;
    const floor = floorAt({ wall: e.object, edge: e, origin: o, source: visionSource });
    const band = shadowBand(eye, floor, bottom, top);
    if (!band) continue;
    const a = { x: e.a.x, y: e.a.y }, b = { x: e.b.x, y: e.b.y };
    walls.push({ id: e.id, a, b, bottom, top, floor, ...band });
  }
  // One lean point for this eye (lean.js), every wall seen from it.
  const leanAt = eyeLeanPoint(o, [...walls, ...leanWalls], lean);
  for (const w of walls) w.v = vantageFor(o, leanAt, w.a, w.b);
  const info = { o: { x: o.x, y: o.y }, eye, doors: doorGeneration, doorIds: [...doorIds], covered: coveredKey(doorIds, visionSource), walls, overhead, lean: leanAt, reach: bounds ? farthestCorner(o, bounds) : Infinity };
  infoByLos.set(los, info);
  if (debugOn() && token.controlled) {
    // One line per change: the walls see-under pushed in this line of sight,
    // and the strips worked out for it (only what changed since the last line).
    const pushed = new Map([...(los.edges ?? [])].filter(e => e?.wpPushed).map(e => [e.id, `k=${(+e.wpPushed).toFixed(3)}`]));
    const strips = new Map(walls.map(w => [w.id, `${Number.isFinite(w.bottom) ? +w.bottom.toFixed(2) : "-inf"}..${+w.top.toFixed(2)} k=${w.kNear.toFixed(3)}..${w.kFar.toFixed(3)}`]));
    log(`${token.name} eye=${eye} pushed ${traceChanges(`push:${token.id}`, pushed)} | strips ${traceChanges(`strips:${token.id}`, strips)}`);
  }
  return info;
}

// The eye's one lean point for a vision source (api.leanPoint with no wall):
// from its strips' info when heights apply, else its centre.
export function eyeLean(visionSource) {
  let info = null;
  try { info = sourceInfo(visionSource); } catch { info = null; }
  if (info?.lean) return { x: info.lean.x, y: info.lean.y };
  const o = visionSource?.los?.origin ?? { x: visionSource?.x, y: visionSource?.y };
  return Number.isFinite(o?.x) && Number.isFinite(o?.y) ? { x: o.x, y: o.y } : null;
}

// The strips as flat quads, each cut short where it runs past everything the
// viewer can see (`reach` px from the eye).
export function stripQuads(info, minStrip = 0) {
  const out = [];
  for (const w of info.walls) {
    const v = w.v ?? info.o;   // where the viewer leans to for this wall (lean.js)
    const d = segmentDistance(v, w.a, w.b);
    if (!(d > EPS)) continue;
    const kMax = (info.reach + Math.hypot(v.x - info.o.x, v.y - info.o.y)) / d;
    if (w.kNear >= kMax) continue;
    const kFar = Math.min(w.kFar, kMax * 1.01);
    if (minStrip > 0 && d * (kFar - w.kNear) < minStrip) continue;   // thinner than the quality's detail
    const q = stripQuad(v, w.a, w.b, w.kNear, kFar);
    // How far from the token's centre the strip starts (sector culling):
    // the nearest point of its outline (the centre is never inside it).
    let near = Infinity;
    for (let i = 0; i < 8; i += 2) {
      const j = (i + 2) % 8;
      near = Math.min(near, segmentDistance(info.o, { x: q[i], y: q[i + 1] }, { x: q[j], y: q[j + 1] }));
    }
    q.near = near;
    out.push(q);
  }
  return out;
}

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

// The bearings a strip covers from o: { s, w } (start, width; under pi, as
// a wall never passes through the eye).
function bearings(o, q) {
  const ta = Math.atan2(q[1] - o.y, q[0] - o.x), tb = Math.atan2(q[3] - o.y, q[2] - o.x);
  let d = norm(tb - ta); if (d > Math.PI) d -= TAU;
  return d >= 0 ? { s: norm(ta), w: d } : { s: norm(tb), w: -d };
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
// Clipper's work to what the viewer actually looks at.
export function cutPolygon(points, quads, origin = null, C = globalThis.ClipperLib) {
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
  // as seen (0.2.0: where a house's walls meet, where the partition meets
  // the side wall).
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

// The strips of a viewer, worked out once per line of sight.
function quadsOf(info) {
  const { key, minStrip } = quality();
  if (info.quadsKey !== key) { info.quads = stripQuads(info, minStrip); info.quadsKey = key; }
  return info.quads;
}

// Whether (x, y) is inside the flat polygon (even-odd).
function insideFlat(flat, x, y) {
  let c = false;
  for (let i = 0, j = flat.length - 2; i < flat.length; j = i, i += 2) {
    const yi = flat[i + 1], yj = flat[j + 1];
    if ((yi > y) !== (yj > y) && x < (flat[j] - flat[i]) * (y - yi) / (yj - yi) + flat[i]) c = !c;
  }
  return c;
}

// Whether this viewer's floor at p is hidden (in a strip).
export function inShadow(info, p) {
  return quadsOf(info).some(q => insideFlat(q, p.x, p.y));
}

// The pieces to draw for one shape of a viewer, cached on the shape.
function piecesFor(shape, info) {
  const q = quality();
  const cached = cutByShape.get(shape);
  if (cached && cached.info === info && cached.quality === q.key) return cached.pieces;
  let pieces = null;
  try { pieces = cutPolygon(simplify(shape?.points ?? [], q.tolerance), quadsOf(info), info.o); }
  catch (err) { log(`strips: cut failed, drawn as is: ${err?.message ?? err}`); }
  cutByShape.set(shape, { info, quality: q.key, pieces });
  return pieces;
}

// Draw the pieces into a Graphics already filling. false: couldn't (draw the shape instead).
function drawPieces(g, pieces) {
  if (typeof g.drawPolygon !== "function" || typeof g.beginHole !== "function" || typeof g.endHole !== "function") return false;
  for (const { outer, holes } of pieces) {
    if (outer.length < 6) continue;
    g.drawPolygon(outer);
    if (!holes.length) continue;
    g.beginHole();
    for (const h of holes) if (h.length >= 6) g.drawPolygon(h);
    g.endHole();
  }
  return true;
}

// shape -> pieces for every active viewer with strips, this refresh (and
// those viewers' strip data).
function planFor(sources) {
  const plan = new Map(), infos = [];
  for (const source of sources ?? []) {
    if (!source?.hasActiveLayer && source?.hasActiveLayer !== undefined) continue;
    const info = sourceInfo(source);
    if (!info?.walls.length && !info?.overhead?.length) continue;
    infos.push(info);
    for (const shape of [source.shape, source.light]) {
      if (!shape || plan.has(shape)) continue;
      const pieces = piecesFor(shape, info);
      if (pieces) plan.set(shape, pieces);
    }
  }
  return { plan, infos };
}

// A token that is seen (its top above the line of sight over the wall) but
// stands where the floor is hidden would be drawn under the fog. Its own
// artwork, by its alpha, is added to the vision as a preview: the token
// shows, the floor around it doesn't, and nothing is explored (fog commits
// with previews hidden). 0.3.3; 0.3.0-0.3.2 revealed an ellipse or square.
//
// Each silhouette is a sprite of the token's texture, placed like its mesh,
// with a tiny filter writing the vision mask's red from the art's alpha.
// They're children of the two preview Graphics (which core clears, but not
// their children), so they're removed at the start of every refresh.
const silhouettes = [];
let alphaFilter = null;
const ALPHA_TO_RED = `varying vec2 vTextureCoord;
uniform sampler2D uSampler;
void main(void) {
  float a = texture2D(uSampler, vTextureCoord).a;
  gl_FragColor = vec4(a, 0.0, 0.0, a);
}`;

export function clearSilhouettes() {
  for (const s of silhouettes.splice(0)) {
    try { s.parent?.removeChild(s); s.destroy?.(); } catch { /* already gone with the canvas */ }
  }
}

function silhouette(token) {
  const mesh = token.mesh;
  const P = globalThis.PIXI;
  if (!mesh?.texture || !P?.Sprite || !P?.Filter) return null;
  alphaFilter ??= new P.Filter(undefined, ALPHA_TO_RED);
  // The art with its small enclosed holes filled (token-reveal.js), so a
  // face's eyes don't turn into dark holes once Foundry blurs the mask.
  const art = revealTexture(mesh.texture);
  const s = new P.Sprite(art.texture);
  if (mesh.anchor) s.anchor.set(mesh.anchor.x, mesh.anchor.y);
  if (mesh.localTransform && (!mesh.parent || mesh.parent === globalThis.canvas?.primary)) s.transform.setFromMatrix(mesh.localTransform);
  else { s.position.set(mesh.x ?? token.center.x, mesh.y ?? token.center.y); s.scale.set(mesh.scale?.x ?? 1, mesh.scale?.y ?? 1); s.rotation = mesh.rotation ?? 0; }
  if (art.sx !== 1 || art.sy !== 1) s.scale.set(s.scale.x * art.sx, s.scale.y * art.sy);
  s.filters = [alphaFilter];
  s.eventMode = "none";
  return s;
}

export function revealSeenTokens(vision, infos) {
  const targets = [vision?.sight?.preview, vision?.light?.mask?.preview].filter(g => g && typeof g.addChild === "function");
  if (!targets.length || !infos.length) return 0;
  let n = 0;
  for (const token of globalThis.canvas?.tokens?.placeables ?? []) {
    if (!token?.document || token.isPreview) continue;
    const c = token.center;
    if (!c || !infos.some(info => inShadow(info, c))) continue;
    let seen = false;
    try { seen = token.isVisible === true; } catch { seen = false; }
    if (!seen) continue;
    let added = 0;
    for (const g of targets) {
      const s = silhouette(token);
      if (!s) break;
      g.addChild(s); silhouettes.push(s); added++;
    }
    if (added) n++;
  }
  return n;
}

// libWrapper WRAPPER on CanvasVisibility#refreshVisibility: always calls through.
export function refreshVisibilityWrapper(wrapped, ...args) {
  const vision = this?.vision;
  clearSilhouettes();
  let plan = null, infos = [];
  try { if (vision) ({ plan, infos } = planFor(globalThis.canvas?.effects?.visionSources?.values?.() ?? globalThis.canvas?.effects?.visionSources)); }
  catch (err) { log(`strips: planning failed, plain Wall Height: ${err?.message ?? err}`); }
  if (!plan?.size) return wrapped(...args);
  const restore = [];
  for (const g of [vision.sight, vision.light?.mask]) {
    if (!g || typeof g.drawShape !== "function") continue;
    const own = Object.hasOwn(g, "drawShape"), original = g.drawShape;
    g.drawShape = function (shape, ...rest) {
      const pieces = plan.get(shape);
      if (pieces) {
        try { if (drawPieces(this, pieces)) return this; }
        catch (err) { log(`strips: draw failed: ${err?.message ?? err}`); }
      }
      return original.call(this, shape, ...rest);
    };
    restore.push(() => { if (own) g.drawShape = original; else delete g.drawShape; });
  }
  let result;
  try { result = wrapped(...args); }
  finally { for (const r of restore) r(); }
  try { revealSeenTokens(vision, infos); }
  catch (err) { log(`strips: token reveal failed: ${err?.message ?? err}`); }
  return result;
}

// Whether a token at test point p is hidden from this vision source behind a low wall.
export function tokenHidden(visionSource, target, p) {
  const info = sourceInfo(visionSource);
  if ((!info?.walls.length && !info?.overhead?.length) || !p) return false;
  const lo = Number(target?.document?.elevation ?? 0);
  const hi = wallHeight.topOf(target) ?? lo;
  return info.walls.some(w => hiddenBehind(w.v ?? info.o, info.eye, w, p, lo, hi))
    || info.overhead.some(w => hiddenBehind(info.o, info.eye, w, p, lo, hi));
}

// libWrapper WRAPPER on DetectionMode#_testLOS: always calls through; a
// token it says is in sight but hidden behind a low wall isn't.
export function testLOSWrapper(wrapped, visionSource, mode, target, test, ...rest) {
  const seen = wrapped(visionSource, mode, target, test, ...rest);
  if (!seen || !this?.walls) return seen;
  try {
    const TokenCls = globalThis.foundry?.canvas?.placeables?.Token;
    if (!target || (TokenCls && !(target instanceof TokenCls))) return seen;
    if (tokenHidden(visionSource, target, test?.point)) return false;
  } catch (err) { log(`strips: token test failed: ${err?.message ?? err}`); }
  return seen;
}

// For macros/benchmark.js: the whole strip pipeline for one vision source,
// fresh (no caches), at a given quality: { walls, overhead, strips, pieces, ms }.
export function measureStrips(visionSource, level = quality().key) {
  const { tolerance, minStrip } = QUALITY[level] ?? QUALITY.high;
  const los = visionSource?.los;
  const t0 = performance.now();
  if (los) infoByLos.delete(los);
  const info = sourceInfo(visionSource);
  if (!info) return null;
  const quads = stripQuads(info, minStrip);
  let pieces = 0;
  for (const shape of new Set([visionSource.shape, visionSource.light])) {
    if (!shape?.points) continue;
    pieces += cutPolygon(simplify(shape.points, tolerance), quads, info.o)?.length ?? 0;
  }
  const ms = performance.now() - t0;
  if (los) infoByLos.delete(los);
  return { walls: info.walls.length, overhead: info.overhead.length, strips: quads.length, pieces, ms };
}
