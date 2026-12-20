// height-model/edges.js — the bounds of an edge for a viewer, and whose edge it is.
// The only file that asks the other modules' adapters in compat/.

import * as slowDoors from "../compat/slow-doors.js";
import * as penumbra from "../compat/penumbra.js";
import * as murals from "../compat/murals.js";
import { effectiveWallBounds, sweepBounds, FULL_HEIGHT } from "./heights.js";
import { registeredEdge } from "./registry.js";
import { seesUnder, shadowsDoor, countsForLean } from "./providers.js";

// Sight senses that block like a solid wall where they apply: Normal, and
// Proximity / Reverse Proximity (once Foundry says their threshold
// doesn't let this viewer through). Limited (glass) keeps the plain height band.
let blocking = null;
function blockingSenses() {
  const T = CONST.EDGE_SENSE_TYPES;
  return blocking ??= new Set([T.NORMAL, T.PROXIMITY, T.DISTANCE]);
}

// Whether a Proximity / Reverse Proximity edge lets sight from this point
// through (core's own Edge#applyThreshold: true = the wall is ignored here).
function thresholdLetsThrough(edge, origin, externalRadius = 0, type = "sight") {
  return edge.applyThreshold(type, origin, externalRadius);
}

// Whether an edge's sight blocks like a solid wall for a viewer at origin.
function blocksSightFrom(edge, origin, externalRadius = 0) {
  return blockingSenses().has(edge?.sight) && !thresholdLetsThrough(edge, origin, externalRadius);
}

function ownedByAnotherModule(edge) {
  return registeredEdge(edge.id) !== null || slowDoors.ownsEdge(edge) || penumbra.ownsEdge(edge);
}

// Whether an edge is a plain wall this module may move or strip: a real wall
// (not a boundary or another module's edge) whose sight blocks like a solid
// wall. With an origin, a Proximity wall that lets that viewer through is not.
export function isPlainWall(edge, origin = null, externalRadius = 0) {
  if (!edge?.object || !edge.a || !edge.b) return false;          // boundaries, other modules' edges
  if ((edge.type ?? "wall") !== "wall") return false;
  if (ownedByAnotherModule(edge)) return false;
  if (!blockingSenses().has(edge.sight)) return false;             // limited walls: the plain height band
  if (origin && thresholdLetsThrough(edge, origin, externalRadius)) return false;   // proximity: not for this viewer
  return true;
}

// Each question goes to the registered providers first, then to the modules
// that still answer through their own APIs.

// Whether the edge's owner looks under it itself (Slow Doors' door walls):
// see-under leaves those alone so they are never pushed twice.
export function ownerSeesUnder(edge) {
  return seesUnder(edge.object.document?.id ?? edge.object.id) || slowDoors.managesWall(edge);
}

function doorShadowed(wallId, visionSource) {
  return shadowsDoor(wallId, visionSource) || murals.coversDoorSight(wallId, visionSource);
}

function wallCountsForLean(wallId) {
  return countsForLean(wallId) || murals.castsEyeShadow(wallId);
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

// Which of these doors another module shadows for this viewer right now: kept
// with the cached strips, so its shadow switching on or off redoes them.
export function coveredKey(doorIds, visionSource) {
  let key = "";
  for (const id of doorIds ?? []) if (doorShadowed(id, visionSource)) key += `${id};`;
  return key;
}

// An edge registered as "other" keeps its wall's bounds.
function boundedEntry(id) {
  const entry = registeredEdge(id);
  return entry?.role === "other" ? null : entry;
}

// api.edgeBounds: { bottom, top } of any edge, for a sweep on `level`. A
// registered edge has its own; one that still carries a marker has the
// marker's; a wall's edge has the wall's as sweeps use them; any other is full height.
export function edgeBounds(edge, level) {
  const own = boundedEntry(edge.id) ?? slowDoors.pieceBounds(edge) ?? penumbra.markedBounds(edge);
  if (own) return { bottom: own.bottom, top: own.top };
  return edge.object ? sweepBounds(edge.object, level) : FULL_HEIGHT;
}

// api.edgeRole: "piece", "lintel" or "light" for an edge another module makes
// (registered, or still carrying a marker); null for any other edge.
export function edgeRole(edge) {
  const entry = registeredEdge(edge.id);
  if (entry) return entry.role;
  const marked = slowDoors.pieceBounds(edge);
  if (marked) return marked.lintel ? "lintel" : "piece";
  return penumbra.ownsEdge(edge) ? "light" : null;
}

const point = p => ({ x: p.x, y: p.y });
const STRIP_ROLES = new Set(["piece", "lintel"]);

// A piece or lintel another module owns: { bottom, top, lintel, wallId }, or
// null. The registry answers first; an edge it lacks may carry Slow Doors' markers.
function pieceOf(e) {
  const entry = registeredEdge(e.id);
  if (entry) return !STRIP_ROLES.has(entry.role) ? null : { bottom: entry.bottom, top: entry.top, lintel: entry.role === "lintel", wallId: entry.wallId };
  const marked = slowDoors.pieceBounds(e);
  return marked && { ...marked, wallId: slowDoors.doorWallId(e) };
}

// The bounds of one edge for this viewer, as a strip's segment:
// { id, a, b, bottom, top }, or null when it hides nothing from it. A
// piece or lintel has its bounds in the registry; a plain wall in its
// flags. See-under and inclusion in the sweep stay Slow Doors' own for its
// edges (an eye inside its bounds: Slow Doors blocks it).
// view: { o, eye, visionSource, level, mode, radius, lean, leanWalls, doorIds };
// doors seen are noted in doorIds, mural walls the lean counts in leanWalls.
export function stripSegment(e, view) {
  const { o, mode, radius, visionSource } = view;
  const piece = pieceOf(e);
  if (piece) {
    // A door another module shadows for this viewer: hidden by it, not twice.
    if (piece.wallId) {
      view.doorIds.add(piece.wallId);
      if (doorShadowed(piece.wallId, visionSource)) return null;
    }
    if (!blocksSightFrom(e, o, radius) || facesAway(e, o, mode)) return null;
    return { id: e.id, a: point(e.a), b: point(e.b), bottom: piece.bottom, top: piece.top, piece: true, lintel: piece.lintel };
  }
  if (!isPlainWall(e, o, radius) || facesAway(e, o, mode)) {
    // A mural wall below the eye: no strip of Wall Profile's, but it counts for the lean.
    const wallId = e.object?.id;
    if (wallId && view.lean > 0 && wallCountsForLean(wallId)) {
      const { top } = effectiveWallBounds(e.object, view.level);
      if (Number.isFinite(top) && top < view.eye) view.leanWalls.push({ a: point(e.a), b: point(e.b) });
    }
    return null;
  }
  const { bottom, top } = effectiveWallBounds(e.object, view.level);
  return { id: e.id, a: point(e.a), b: point(e.b), bottom, top };
}
