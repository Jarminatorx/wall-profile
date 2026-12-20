// shadow-strips.js — Shadow strips behind walls lower than the eye.
//
// The height test lets an eye above a wall's top see over it, at every distance.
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
// Anything unexpected draws the shape as it was: the plain height band.
//
// Tokens in a strip (DetectionMode#_testLOS WRAPPER): hidden unless their
// eye rises above the line of sight over the wall,
// or their feet are below the line under a raised wall. Not registered when
// Alternative Token Visibility is active: it decides token visibility.

import { sightEffectsOn, log, debugOn, traceChanges, errorOnce } from "./const.js";
import { heightsOn } from "./height-flags.js";
import { eye as eyeOf, isToken } from "./model/eye.js";
import { floorAt, levelOfSource } from "./model/floor.js";
import { effectiveWallBounds } from "./model/heights.js";
import { sourceOrigin, sweptEye, pushedEdges } from "./model/sweeps.js";
import { isPlainWall, blocksSightFrom } from "./see-under.js";
import * as slowDoors from "./compat/slow-doors.js";
import * as murals from "./compat/murals.js";
import { leanOf } from "./lean.js";
import { revealTexture } from "./token-reveal.js";
import { quality, simplify, QUALITY } from "./quality.js";
import { EPS, shadowBand, farthestCorner, hiddenBehind } from "./core/geometry.js";
import { eyeLeanPoint, vantageFor } from "./core/lean.js";
import { stripQuads, insideFlat } from "./core/strips.js";
import { cutPolygon } from "./core/cut.js";
import { deepFreeze } from "./core/freeze.js";

// A source's los polygon -> { info, doors, doorIds, covered }: its low walls
// (recomputed with the los) and what they were worked out against.
const viewByLos = new WeakMap();
const quadsByInfo = new WeakMap();     // an info -> { key, quads }: its strips at one quality
const cutByShape = new WeakMap();      // a drawn shape -> { info, quality, pieces } (pieces null: draw as is)

// Slow Doors' pieces move without the walls changing: every
// "slowDoors.edgesChanged" makes the strips worked out before it stale.
let doorGeneration = 0;
export function doorsMoved() {
  doorGeneration++;
}

function tokenOf(visionSource) {
  const object = visionSource?.object;
  return isToken(object) ? object : null;
}

// Whether a one-way wall lets this eye's sight through (core's
// _testEdgeInclusion rule, V14 14.367): then it hides nothing from it, low
// or raised. Collinear with the eye: nothing either.
function facesAway(edge, o, mode) {
  const side = edge.orientPoint(o);
  if (!side) return true;
  if (!edge.direction) return false;
  const edm = CONST.EDGE_DIRECTION_MODES;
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

const point = p => ({ x: p.x, y: p.y });

// The band one edge throws for this viewer: { id, a, b, bottom, top }, or
// null. A Slow Doors piece or lintel carries
// its band on the edge; a plain wall in its flags. See-under and inclusion in
// the sweep stay Slow Doors' own for its edges (an eye inside its band: Slow
// Doors blocks it). Notes doors seen and mural walls the lean counts in `view`.
function edgeBand(e, view) {
  const { o, mode, radius, visionSource } = view;
  const piece = slowDoors.pieceBounds(e);
  if (piece) {
    // A door Wall Murals shadows for this viewer: hidden by murals, not twice.
    const doorId = slowDoors.doorWallId(e);
    if (doorId) {
      view.doorIds.add(doorId);
      if (murals.coversDoorSight(doorId, visionSource)) return null;
    }
    if (!blocksSightFrom(e, o, radius) || facesAway(e, o, mode)) return null;
    return { id: e.id, a: point(e.a), b: point(e.b), bottom: piece.bottom, top: piece.top, piece: true, lintel: piece.lintel };
  }
  if (!isPlainWall(e, o, radius) || facesAway(e, o, mode)) {
    // A mural wall below the eye: no strip of Wall Profile's, but it counts for the lean.
    const wallId = e.object?.id;
    if (wallId && view.lean > 0 && murals.castsEyeShadow(wallId)) {
      const { top } = effectiveWallBounds(e.object, view.level);
      if (Number.isFinite(top) && top < view.eye) view.leanWalls.push({ a: point(e.a), b: point(e.b) });
    }
    return null;
  }
  const { bottom, top } = effectiveWallBounds(e.object, view.level);
  return { id: e.id, a: point(e.a), b: point(e.b), bottom, top };
}

// The low walls a vision source looks over: { o, eye, walls: [{ a, b, bottom,
// top, floor, kNear, kFar, vantage }], overhead, lean, reach }, frozen, or
// null when strips don't apply. `overhead`: walls raised above the eye, for
// the token test. `vantage`: where the viewer leans to for that wall.
export function sourceInfo(visionSource) {
  if (!sightEffectsOn() || !heightsOn()) return null;
  const token = tokenOf(visionSource);
  const los = visionSource?.los;
  if (!token || !los) return null;
  // The eye this line of sight was swept with; the token's live eye only
  // when the sweep didn't record one.
  const eye = sweptEye(los) ?? eyeOf(token);
  const cached = viewByLos.get(los);
  if (cached && cached.info.eye === eye && cached.doors === doorGeneration
      && cached.covered === coveredKey(cached.doorIds, visionSource)) return cached.info;
  const o = sourceOrigin(visionSource);
  const bounds = los.getBounds();
  const low = [];
  const candidates = los.level.edges.getEdges(bounds, { includeInnerBounds: false, includeOuterBounds: false });
  const overhead = [];
  const lean = leanOf(token);
  // The ground behind every wall of this line of sight: its level's floor.
  // (A lintel's own floor is the doorway's sill; when the doorway is raised,
  // the lintel below it hides the floor up to the sill.)
  const level = levelOfSource(visionSource);
  const floor = floorAt(level);
  const view = {
    o, eye, visionSource, level,
    mode: los.config?.edgeDirectionMode,
    radius: los.config?.externalRadius ?? 0,
    lean: lean.reach,
    leanWalls: [],            // walls with no strip of ours that still count for the lean
    doorIds: new Set()
  };
  for (const e of candidates) {
    const seg = edgeBand(e, view);
    if (!seg) continue;
    // Raised above the eye: sight passes under it, but something floating
    // behind it can still be wholly hidden (token test only).
    if (Number.isFinite(seg.bottom) && seg.bottom - eye > EPS) { overhead.push(seg); continue; }
    if (!Number.isFinite(seg.top)) continue;
    const band = shadowBand(eye, floor, seg.bottom, seg.top);   // only for an eye above its top
    if (band) low.push({ ...seg, floor, ...band });
  }
  // One lean point for this eye (lean.js), every wall seen from it.
  const leanAt = eyeLeanPoint(o, [...low, ...view.leanWalls], lean.reach, lean.rangePx);
  const walls = low.map(w => ({ ...w, vantage: vantageFor(o, leanAt, w.a, w.b) }));
  const info = deepFreeze({ o: point(o), eye, walls, overhead, lean: leanAt, reach: bounds ? farthestCorner(o, bounds) : Infinity });
  const doorIds = [...view.doorIds];
  viewByLos.set(los, { info, doors: doorGeneration, doorIds, covered: coveredKey(doorIds, visionSource) });
  if (debugOn() && token.controlled) {
    // One line per change: the walls see-under pushed in this line of sight,
    // and the strips worked out for it (only what changed since the last line).
    const pushed = new Map([...pushedEdges(los)].map(([e, k]) => [e.id, `k=${(+k).toFixed(3)}`]));
    const strips = new Map(walls.map(w => [w.id, `${Number.isFinite(w.bottom) ? +w.bottom.toFixed(2) : "-inf"}..${+w.top.toFixed(2)} k=${w.kNear.toFixed(3)}..${w.kFar.toFixed(3)}`]));
    log(`${token.name} eye=${eye} pushed ${traceChanges(`push:${token.id}`, pushed)} | strips ${traceChanges(`strips:${token.id}`, strips)}`);
  }
  return info;
}

// api.sourceInfo: a copy with the cache's keys, so a caller cannot alter what is cached.
export function sourceInfoCopy(visionSource) {
  const info = sourceInfo(visionSource);
  if (!info) return null;
  const { doors, doorIds, covered } = viewByLos.get(visionSource.los);
  return { ...structuredClone(info), doors, doorIds: [...doorIds], covered };
}

// The eye's one lean point for a vision source (api.leanPoint with no wall):
// from its strips' info when heights apply, else its centre.
export function eyeLean(visionSource) {
  let info = null;
  try { info = sourceInfo(visionSource); }
  catch (err) { errorOnce("strips.eyeLean", "the lean point failed; leanPoint gives the token's centre", err); }
  if (info?.lean) return { x: info.lean.x, y: info.lean.y };
  const o = sourceOrigin(visionSource);
  return Number.isFinite(o?.x) && Number.isFinite(o?.y) ? { x: o.x, y: o.y } : null;
}

// The strips of a viewer, worked out once per line of sight.
function quadsOf(info) {
  const { key, minStrip } = quality();
  let memo = quadsByInfo.get(info);
  if (memo?.key !== key) quadsByInfo.set(info, memo = { key, quads: stripQuads(info, minStrip) });
  return memo.quads;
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
  try { pieces = cutPolygon(simplify(shape?.points ?? [], q.tolerance), quadsOf(info), info.o, globalThis.ClipperLib); }
  catch (err) { errorOnce("strips.cut", "strips: cutting a vision shape failed; it is drawn without its strips", err); }
  cutByShape.set(shape, { info, quality: q.key, pieces });
  return pieces;
}

// Draw the pieces into a Graphics already filling. false: couldn't (draw the shape instead).
function drawPieces(g, pieces) {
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
// with previews hidden).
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
  // A silhouette whose vision Graphics went with the canvas is already destroyed with it.
  for (const s of silhouettes.splice(0)) if (!s.destroyed) s.destroy();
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
  const targets = [vision.sight.preview, vision.light.mask.preview];
  if (!targets.length || !infos.length) return 0;
  let n = 0;
  for (const token of globalThis.canvas?.tokens?.placeables ?? []) {
    if (!token?.document || token.isPreview) continue;
    const c = token.center;
    if (!c || !infos.some(info => inShadow(info, c))) continue;
    let seen = false;
    try { seen = token.isVisible === true; }
    catch (err) { errorOnce("strips.isVisible", "a token's visibility failed; tokens in shadow strips stay hidden", err); }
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
  catch (err) { errorOnce("strips.plan", "strips: planning failed; vision keeps the plain height band", err); }
  if (!plan?.size) return wrapped(...args);
  const restore = [];
  for (const g of [vision.sight, vision.light.mask]) {
    const own = Object.hasOwn(g, "drawShape"), original = g.drawShape;
    g.drawShape = function (shape, ...rest) {
      const pieces = plan.get(shape);
      if (pieces) {
        try { if (drawPieces(this, pieces)) return this; }
        catch (err) { errorOnce("strips.draw", "strips: drawing failed; Foundry draws that shape itself", err); }
      }
      return original.call(this, shape, ...rest);
    };
    restore.push(() => { if (own) g.drawShape = original; else delete g.drawShape; });
  }
  let result;
  try { result = wrapped(...args); }
  finally { for (const r of restore) r(); }
  try { revealSeenTokens(vision, infos); }
  catch (err) { errorOnce("strips.reveal", "strips: revealing seen tokens failed; they stay under the fog", err); }
  return result;
}

// Whether a token at test point p is hidden from this vision source behind a low wall.
export function tokenHidden(visionSource, target, p) {
  const info = sourceInfo(visionSource);
  if ((!info?.walls.length && !info?.overhead?.length) || !p) return false;
  const lo = Number(target?.document?.elevation ?? 0);
  const hi = eyeOf(target);
  return info.walls.some(w => hiddenBehind(w.vantage ?? info.o, info.eye, w, p, lo, hi))
    || info.overhead.some(w => hiddenBehind(info.o, info.eye, w, p, lo, hi));
}

// libWrapper WRAPPER on DetectionMode#_testLOS: always calls through; a
// token it says is in sight but hidden behind a low wall isn't.
export function testLOSWrapper(wrapped, visionSource, mode, target, test, ...rest) {
  const seen = wrapped(visionSource, mode, target, test, ...rest);
  if (!seen || !this?.walls) return seen;
  try {
    if (!isToken(target)) return seen;
    if (tokenHidden(visionSource, target, test?.point)) return false;
  } catch (err) { errorOnce("strips.tokenTest", "strips: the hidden-token test failed; Foundry's own answer stands", err); }
  return seen;
}

// For macros/benchmark.js: the whole strip pipeline for one vision source,
// fresh (no caches), at a given quality: { walls, overhead, strips, pieces, ms }.
export function measureStrips(visionSource, level = quality().key) {
  const { tolerance, minStrip } = QUALITY[level] ?? QUALITY.high;
  const los = visionSource?.los;
  const t0 = performance.now();
  if (los) viewByLos.delete(los);
  const info = sourceInfo(visionSource);
  if (!info) return null;
  const quads = stripQuads(info, minStrip);
  let pieces = 0;
  for (const shape of new Set([visionSource.shape, visionSource.light])) {
    if (!shape?.points) continue;
    pieces += cutPolygon(simplify(shape.points, tolerance), quads, info.o, globalThis.ClipperLib)?.length ?? 0;
  }
  const ms = performance.now() - t0;
  if (los) viewByLos.delete(los);
  return { walls: info.walls.length, overhead: info.overhead.length, strips: quads.length, pieces, ms };
}
