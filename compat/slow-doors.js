// compat/slow-doors.js — the only file that knows Slow Doors' edge markers.
// Slow Doors' own edges carry their heights on the edge. Door pieces and
// lintels throw shadow strips like walls; reveal funnels and
// light-only copies are left alone, and see-under and sight inclusion stay
// Slow Doors' own for all of them.
// Sweeps work on copies of edges; the id prefix survives copying, the
// markers may not, so both are checked.

import { errorOnce } from "../const.js";

const SLOW_DOORS_ID = "slow-doors";
const ID_PREFIX = "slow-doors-";
const MARKERS = ["slowDoorsPieceBounds", "slowDoorsReveal", "slowDoorsLight"];

export function isActive() {
  return game.modules.get(SLOW_DOORS_ID)?.active === true;
}

// Strips: a door piece (an open Swing leaf, a sliding panel) and a
// lintel (the wall above a doorway, or below a raised one, which
// Slow Doors carries while it holds the real wall edge open) throw shadow
// strips like walls. Their band is on the edge, as slowDoorsPieceBounds =
// { bottom, top, frame?, lintel?, floor? } (no wall: object is null).
// Reveal funnels and light-only copies stay Slow Doors' own.
// { bottom, top, lintel } for a piece or lintel, else null.
export function pieceBounds(edge) {
  if (typeof edge?.id !== "string" || !edge.id.startsWith(ID_PREFIX)) return null;
  const pb = edge.slowDoorsPieceBounds;
  if (!pb || edge.slowDoorsReveal || edge.slowDoorsLight) return null;
  const num = (v, none) => (v === null || v === undefined || !Number.isFinite(Number(v)) ? none : Number(v));
  return { bottom: num(pb.bottom, -Infinity), top: num(pb.top, Infinity), lintel: pb.lintel === true };
}

// Slow Doors replaces a moving door's piece edges every frame and fires
// "slowDoors.edgesChanged" (wallDoc) once per door per frame, and once when
// it stops.
export function onEdgesChanged(fn) {
  Hooks.on("slowDoors.edgesChanged", fn);
}

// The door walls Slow Doors looks under itself. Slow Doors applies its
// own look-down to a door wall in every state (closed, moving, open), so
// that it looks the same with or without this module; see-under leaves
// those walls alone so they are never pushed twice. Strips and token hiding
// still apply to them. Asked through Slow Doors' API,
// managesWall(wallId) -> boolean; a Slow Doors without it manages nothing
// here (see-under then pushes its closed door walls).
export function managesWall(edge) {
  const wallId = edge?.object?.document?.id ?? edge?.object?.id;
  if (!wallId) return false;
  const fn = game.modules.get(SLOW_DOORS_ID)?.api?.managesWall;
  if (typeof fn !== "function" || !isActive()) return false;
  try { return fn(wallId) === true; }
  catch (err) { errorOnce("slow-doors.managesWall", "Slow Doors' api.managesWall failed; see-under pushes its door walls too", err); return false; }
}

// Whether this edge belongs to Slow Doors.
export function ownsEdge(edge) {
  if (!edge) return false;
  if (typeof edge.id === "string" && edge.id.startsWith(ID_PREFIX)) return true;
  return MARKERS.some(m => edge[m] !== undefined && edge[m] !== null);
}

// Slow Doors' "Apply Wall Changes Immediately" (client setting
// liveWallConfig, every wall's window): while it's on, Wall Profile's
// copy of it stands aside, so nothing is saved twice.
export function appliesWallChangesImmediately() {
  if (!isActive()) return false;
  try { return game.settings.get(SLOW_DOORS_ID, "liveWallConfig") === true; }
  catch (err) { errorOnce("slow-doors.liveWallConfig", "Slow Doors' liveWallConfig setting can't be read; Wall Profile applies wall changes itself", err); return false; }
}

// A field of Slow Doors' own section in the wall's window: it saves those itself.
export function ownsField(el) {
  return !!el?.closest?.(".sd-section, .slow-doors-config-fieldset");
}

// The door wall a Slow Doors piece or lintel edge belongs to: its
// slowDoorsPieceBounds.wallId if Slow Doors writes one, else the id
// "slow-doors-<wallId>-<piece>" (Foundry ids are 16 letters and digits).
export function doorWallId(edge) {
  const own = edge?.slowDoorsPieceBounds?.wallId;
  if (typeof own === "string" && own) return own;
  const m = /^slow-doors-([A-Za-z0-9]{16})-/.exec(String(edge?.id ?? ""));
  return m ? m[1] : null;
}
