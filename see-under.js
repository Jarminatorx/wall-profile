// see-under.js — (1) Seeing under raised walls.
//
// A wall whose bottom is above the floor blocks a viewer whose eye is inside
// its height band (Wall Height's rule). Looking under it, that viewer still
// sees the floor beyond, out to where the line of sight under the wall meets
// it. So, per viewer, the wall's edge in that viewer's sight sweep is
// replaced by its line pushed away by k = (eye - floor) / (eye - bottom).
// This changes Foundry's real line of sight (and so what tokens are seen).
// Slow Doors 1.44.10 does this for the wall above an open doorway; this is
// the general version. 0.4.8: walls Slow Doors reports it manages
// (compat/slow-doors.js managesWall) are left to it.
//
// Hook: a libWrapper WRAPPER on ClockwiseSweepPolygon#_identifyEdges (V14
// 14.367: called by #_compute and #_testCollision; it fills this.edges with
// clones of the level's edges that passed _testEdgeInclusion, Wall Height's
// wrapper included). The 14.367 probe saw every sight sweep go through it.
// Nothing is placed in canvas.edges: a sweep that somehow skipped this would
// get plain Wall Height, never worse.
//
// Crossings: a sweep splits edges only where it knows they cross
// (edge.intersections[level], learnt from CanvasEdges). A pushed edge is
// new geometry, so once anything moved, the crossings of this sweep's own
// edge set are worked out again: just the moved edges' when there are few,
// else the whole set (Edge.identifyEdgeIntersections, as Heightmaps' sight
// polygon does). The set holds clones, so the shared edges' crossings are
// never touched.

import { isEnabled, log } from "./const.js";
import * as wallHeight from "./compat/wall-height.js";
import * as slowDoors from "./compat/slow-doors.js";
import * as penumbra from "./compat/penumbra.js";
import { getWallBounds } from "./wall-bounds.js";
import { floorAt } from "./floor.js";
import { EPS, pushFactor, pushPoint, segmentDistance, farthestCorner } from "./geometry.js";

// Sight senses that block like a solid wall where they apply: Normal, and
// Proximity / Reverse Proximity (0.5: once Foundry says their threshold
// doesn't let this viewer through). Limited (glass) stays Wall Height's.
function blockingSenses() {
  const T = globalThis.CONST?.EDGE_SENSE_TYPES ?? globalThis.CONST?.WALL_SENSE_TYPES ?? {};
  return new Set([T.NORMAL ?? 20, T.PROXIMITY ?? 30, T.DISTANCE ?? 40]);
}

// Whether a Proximity / Reverse Proximity edge lets sight from this point
// through (core's own Edge#applyThreshold: true = the wall is ignored here).
export function thresholdLetsThrough(edge, origin, externalRadius = 0, type = "sight") {
  if (typeof edge?.applyThreshold !== "function" || !origin) return false;
  try { return edge.applyThreshold(type, origin, externalRadius) === true; }
  catch { return false; }
}

// Whether an edge's sight blocks like a solid wall for a viewer at origin.
export function blocksSightFrom(edge, origin, externalRadius = 0) {
  return blockingSenses().has(edge?.sight) && !thresholdLetsThrough(edge, origin, externalRadius);
}

// Whether an edge is a plain wall this module may move or strip: a real wall
// (not a boundary or another module's edge) whose sight blocks like a solid
// wall. With an origin, a Proximity wall that lets that viewer through is not.
export function isPlainWall(edge, origin = null, externalRadius = 0) {
  if (!edge?.object || !edge.a || !edge.b) return false;          // boundaries, other modules' edges
  if ((edge.type ?? "wall") !== "wall") return false;
  if (slowDoors.ownsEdge(edge) || penumbra.ownsEdge(edge)) return false;
  if (!blockingSenses().has(edge.sight)) return false;             // limited walls: Wall Height's result
  if (origin && thresholdLetsThrough(edge, origin, externalRadius)) return false;   // proximity: not for this viewer
  return true;
}

// The viewer's eye for this sweep, or null when this sweep isn't a token's
// sight (movement, light, sound) or heights don't apply here.
export function sweepEye(poly) {
  if (poly?.config?.type !== "sight") return null;
  if (!wallHeight.heightsApply(poly.scene ?? globalThis.canvas?.scene)) return null;
  const object = wallHeight.sourceObject(poly);
  const TokenCls = globalThis.foundry?.canvas?.placeables?.Token;
  if (!object || (TokenCls && !(object instanceof TokenCls))) return null;
  const span = wallHeight.sourceSpan(poly);
  if (!span || !Number.isFinite(span.b) || Math.abs(span.t - span.b) > EPS) return null;
  return span.b;
}

// Apply the see-under push to one sweep's edge set. Returns how many edges
// were moved or dropped.
export function seeUnder(poly) {
  if (!isEnabled()) return 0;
  const o = poly?.origin, edges = poly?.edges;
  if (!o || !(edges instanceof Set) || !edges.size) return 0;
  const eye = sweepEye(poly);
  if (eye === null) return 0;
  // The eye this line of sight was swept with (Wall Height's span for this
  // very sweep): shadow strips read it from here, so the see-under push and
  // the strips drawn on the same line of sight never use two different eyes.
  try { poly.wpEye = eye; } catch { /* frozen: strips fall back to losHeight */ }
  const box = poly.config?.boundingBox;
  const reach = box ? farthestCorner(o, box) : Infinity;
  let changed = 0, EdgeCls = null;
  const movedIds = new Set();
  for (const e of [...edges]) {
    if (!isPlainWall(e, o, poly.config?.externalRadius ?? 0)) continue;
    if (slowDoors.managesWall(e)) continue;                          // Slow Doors looks under its own door walls
    const { bottom } = getWallBounds(e.object);
    if (!Number.isFinite(bottom)) continue;
    const floor = floorAt({ wall: e.object, edge: e, origin: o, poly });
    // Only here when it blocks this eye (Wall Height kept it): eye within
    // [bottom, top]. Eye exactly at the bottom: Wall Height's result stands.
    const k = pushFactor(eye, floor, bottom);
    if (k === null) continue;
    EdgeCls ??= e.constructor;
    // Pushed out past everything this sweep can see: the floor shows all the
    // way, the same as an edge beyond the bounds.
    if (segmentDistance(o, e.a, e.b) * k >= reach) { edges.delete(e); movedIds.add(e.id); changed++; continue; }
    try {
      const moved = new e.constructor(pushPoint(o, e.a, k), pushPoint(o, e.b, k), e);
      moved.intersections = {};
      moved.wpPushed = k;   // for the outline view (overlay.js)
      edges.delete(e); edges.add(moved); movedIds.add(e.id);
      changed++;
    } catch (err) { log(`see-under: could not move edge ${e.id}: ${err?.message ?? err}`); }
  }
  if (changed) relinkCrossings(edges, movedIds, poly.level?.id, EdgeCls);

  return changed;
}

// While (moved edges x other edges) stays under this, only the moved edges'
// crossings are worked out again (each against every edge of the sweep,
// bounds first); above it the whole sweep's crossings, as Foundry does it
// (sorted; 3000 walls in one sweep take about 4 ms). test/bench.mjs.
const LOCAL_RELINK_PAIRS = 1.5e6;

function relinkCrossings(edges, movedIds, level, EdgeCls) {
  if (movedIds.size * edges.size > LOCAL_RELINK_PAIRS || typeof EdgeCls?.prototype?.recordIntersections !== "function") {
    if (typeof EdgeCls?.identifyEdgeIntersections === "function") EdgeCls.identifyEdgeIntersections(edges, level);
    return;
  }
  const moved = [], others = [];
  for (const e of edges) (movedIds.has(e.id) ? moved : others).push(e);
  // Crossings with the old (or dropped) positions go. Each sweep edge is a
  // clone with its own lists, so the shared edges never see this.
  for (const e of others) {
    const xs = e.intersections?.[level];
    if (!xs?.length || !xs.some(x => movedIds.has(x.edge?.id))) continue;
    const kept = xs.filter(x => !movedIds.has(x.edge?.id));
    if (kept.length) e.intersections[level] = kept; else delete e.intersections[level];
  }
  const box = e => [Math.min(e.a.x, e.b.x), Math.max(e.a.x, e.b.x), Math.min(e.a.y, e.b.y), Math.max(e.a.y, e.b.y)];
  const otherBoxes = others.map(box);
  moved.forEach((m, i) => {
    const [x0, x1, y0, y1] = box(m);
    for (let j = 0; j < others.length; j++) {
      const b = otherBoxes[j];
      if (b[1] < x0 || b[0] > x1 || b[3] < y0 || b[2] > y1) continue;
      m.recordIntersections(others[j], level);
    }
    for (let j = i + 1; j < moved.length; j++) m.recordIntersections(moved[j], level);
  });
}

// libWrapper WRAPPER on ClockwiseSweepPolygon#_identifyEdges: always calls through.
export function identifyEdgesWrapper(wrapped, ...args) {
  const result = wrapped(...args);
  try { seeUnder(this); }
  catch (err) { log(`see-under failed, plain Wall Height for this sweep: ${err?.message ?? err}`); }
  return result;
}
