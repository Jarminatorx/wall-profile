// see-under.js — Seeing under raised walls.
//
// A wall whose bottom is above the floor blocks a viewer whose eye is inside
// its height band (the height test, sight-wrappers.js). Looking under it, that viewer still
// sees the floor beyond, out to where the line of sight under the wall meets
// it. So, per viewer, the wall's edge in that viewer's sight sweep is
// replaced by its line pushed away by k = (eye - floor) / (eye - bottom).
// This changes Foundry's real line of sight (and so what tokens are seen).
// Slow Doors 1.44.10 does this for the wall above an open doorway; this is
// the general version. Walls Slow Doors reports it manages
// (height-model/edges.js ownerSeesUnder) are left to it.
//
// Hook: a libWrapper WRAPPER on ClockwiseSweepPolygon#_identifyEdges (V14
// 14.367: called by #_compute and #_testCollision; it fills this.edges with
// clones of the level's edges that passed _testEdgeInclusion, the height
// test included). The 14.367 probe saw every sight sweep go through it.
// Nothing is placed in canvas.edges: a sweep that somehow skipped this would
// get the plain height band, never worse.
//
// Crossings: a sweep splits edges only where it knows they cross
// (edge.intersections[level], learnt from CanvasEdges). A pushed edge is
// new geometry, so once anything moved, the crossings of this sweep's own
// edge set are worked out again: just the moved edges' when there are few,
// else the whole set (Edge.identifyEdgeIntersections, as Heightmaps' sight
// polygon does). The set holds clones, so the shared edges' crossings are
// never touched.

import { sightEffectsOn } from "../host/settings.js";
import { errorOnce } from "../host/log.js";
import { recordedSpan, sweepObject, recordEye, recordPushed, forgetPushed } from "../height-model/sweeps.js";
import { isToken } from "../height-model/eye.js";
import { isPlainWall, ownerSeesUnder } from "../height-model/edges.js";
import { heightsOn } from "../host/height-flags.js";
import { placedWallBounds } from "../height-model/heights.js";
import { groundBehind } from "../height-model/providers.js";
import { floorAt, levelOfSweep } from "../height-model/floor.js";
import { segmentDistance } from "../../node_modules/panel-kit/lib/segment.js";
import { EPS, pushFactor, pushPoint, farthestCorner } from "../core/geometry.js";

// The viewer's eye for this sweep, or null when this sweep isn't a token's
// sight (movement, light, sound) or heights don't apply here.
export function sweepEye(poly) {
  if (poly?.config?.type !== "sight") return null;
  if (!heightsOn(poly.scene ?? canvas.scene)) return null;
  if (!isToken(sweepObject(poly.origin, poly.config))) return null;
  const span = recordedSpan(poly);
  if (!span || !Number.isFinite(span.b) || Math.abs(span.t - span.b) > EPS) return null;
  return span.b;
}

// Apply the see-under push to one sweep's edge set. Returns how many edges
// were moved or dropped.
export function seeUnder(poly) {
  forgetPushed(poly);
  if (!sightEffectsOn()) return 0;
  const o = poly?.origin, edges = poly?.edges;
  if (!o || !(edges instanceof Set) || !edges.size) return 0;
  const eye = sweepEye(poly);
  if (eye === null) return 0;
  recordEye(poly, eye);
  const box = poly.config.boundingBox;
  const reach = box ? farthestCorner(o, box) : Infinity;
  const level = levelOfSweep(poly), floor = floorAt(level);
  let changed = 0, EdgeCls = null;
  const movedIds = new Set();
  for (const e of [...edges]) {
    if (!isPlainWall(e, o, poly.config.externalRadius ?? 0)) continue;
    if (ownerSeesUnder(e)) continue;
    const { bottom } = placedWallBounds(e.object, level);
    if (!Number.isFinite(bottom)) continue;
    // Only here when it blocks this eye (the height test kept it): eye within
    // [bottom, top]. Eye exactly at the bottom: the wall blocks.
    const ground = groundBehind({ o, a: e.a, b: e.b, eye, height: bottom, level }) ?? floor;
    const k = pushFactor(eye, ground, bottom);
    if (k === null) continue;
    EdgeCls ??= e.constructor;
    // Pushed out past everything this sweep can see: the floor shows all the
    // way, the same as an edge beyond the bounds.
    if (segmentDistance(o, e.a, e.b) * k >= reach) { edges.delete(e); movedIds.add(e.id); changed++; continue; }
    try {
      const moved = new e.constructor(pushPoint(o, e.a, k), pushPoint(o, e.b, k), e);
      moved.intersections = {};
      recordPushed(poly, moved, k);
      edges.delete(e); edges.add(moved); movedIds.add(e.id);
      changed++;
    } catch (err) { errorOnce("see-under.move", `see-under: edge ${e.id} could not be moved; it blocks where it stands`, err); }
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
  if (movedIds.size * edges.size > LOCAL_RELINK_PAIRS) {
    EdgeCls.identifyEdgeIntersections(edges, level);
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
  catch (err) { errorOnce("see-under.sweep", "see-under failed; the sweep keeps the plain height band", err); }
  return result;
}

export const seeUnderSweep = {
  wraps: [["foundry.canvas.geometry.ClockwiseSweepPolygon.prototype._identifyEdges", identifyEdgesWrapper, "WRAPPER", { perf_mode: "FAST" }]]
};
