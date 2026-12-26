// api.js — game.modules.get("wall-profile").api, the contract Penumbra, Slow
// Doors, Wall Murals and macros read heights through (README: API).

import { setBypass, setting } from "./host/settings.js";
import { wallBoundsUpdate, tokenHeightUpdate, heightsOn, heightsChanged } from "./host/height-flags.js";
import { eye, sourceBounds } from "./height-model/eye.js";
import { sweepSpan } from "./height-model/sweeps.js";
import { sweepEye, seeUnder } from "./vision/see-under.js";
import { sourceInfoCopy, eyeLean, tokenHidden, measureStrips } from "./vision/shadow-strips.js";
import { pushFactor } from "./core/geometry.js";
import { floorAt, levelOfSource } from "./height-model/floor.js";
import { effectiveWallBounds, sweepBounds, blocks } from "./height-model/heights.js";
import { edgeBounds, edgeRole } from "./height-model/edges.js";
import { registerEdge, unregisterEdge, edgesChanged } from "./height-model/registry.js";
import { registerProvider, lightEdgesRead } from "./height-model/providers.js";
import { vantage, leanShare, leanSettings } from "./height-model/lean.js";
import { wallConfigSection } from "./ui/height-config.js";

function controlledWalls() {
  const { controlled, placeables } = canvas.walls;
  return controlled.length ? controlled : placeables;
}

// Saves { bottom, top } on walls (Wall placeables or documents of the viewed
// scene; the controlled walls, or every wall, by default).
async function setWallBounds(bottom, top, walls = controlledWalls()) {
  const list = Array.isArray(walls) ? walls : walls ? [walls] : [];
  const updates = list.map(w => ({ _id: w.document?.id ?? w.id, ...wallBoundsUpdate(bottom, top) }));
  if (updates.length) await canvas.scene.updateEmbeddedDocuments("Wall", updates);
}

// The level a caller's context names: { level }, { poly } or { source }; the viewed level without one.
function levelIn(context) {
  return context?.level ?? context?.poly?.level ?? levelOfSource(context?.source);
}

// Diagnostics, and the two calls macros/benchmark.js times with: this module
// off on this client for a moment, and a source's strips worked out fresh at a quality.
const debug = Object.freeze({ sweepEye, seeUnder, sourceInfo: sourceInfoCopy, tokenHidden, setBypass, measureStrips });

export function makeApi() {
  return {
    // Heights
    heightsApply: (scene) => heightsOn(scene),
    // context: { level } or { poly }, the floor a wall with no bottom counts
    // Default Wall Height from; the viewed level without it.
    getWallBounds: (wall, context) => effectiveWallBounds(wall, levelIn(context)),
    defaultWallHeight: () => setting("defaultWallHeight"),
    // getWallBounds with the scene switch applied: full height where Advanced Vision is off in the wall's scene.
    sweepBounds: (wall, context) => sweepBounds(wall, levelIn(context)),
    // { bottom, top } of any edge as sweeps use them: a registered edge's own,
    // else its wall's (full height with the scene's Advanced Vision off), else
    // full height. context as for getWallBounds.
    edgeBounds: (edge, context) => edgeBounds(edge, levelIn(context)),
    // "piece", "lintel" or "light" for an edge another module makes; null for a wall's edge or any other.
    edgeRole,
    // Whether an edge with these bounds stops a sweep with this span { b, t }.
    blocks,
    wallBoundsUpdate,
    setWallBounds,
    eye: token => eye(token),
    tokenHeightUpdate,
    sourceBounds: docOrObject => sourceBounds(docOrObject),
    sweepSpan,
    // Whether a document update sets or removes a height this module stores.
    heightsChanged,
    // The fieldset this module adds to a wall's window (root: the window's element), or null.
    wallConfigSection,
    // k = (eye - floor) / (eye - h): how far past a wall's edge a line of sight over or under it meets the floor.
    pushFactor,
    // The ground height behind a wall for a line of sight: floorAt({ source })
    // for a vision source (the level its sight is on), floorAt({ level }) for
    // a level, floorAt() for the viewed level.
    floorAt: context => floorAt(levelIn(context)),
    // Lean: where a vision source looks over a low wall's segment a-b from
    // ({x, y}; its centre when Lean is off). With no wall, the eye's one lean
    // point this frame, from which every wall is seen.
    leanPoint: (visionSource, a, b) => (a && b) ? vantage(visionSource, a, b) : eyeLean(visionSource),
    // The lean's fade for that source and wall, 0..1 (1 at the wall, 0 at Lean
    // Range or with Lean off), and its settings { on, inset, range } in scene units.
    leanFade: (visionSource, a, b) => leanShare(visionSource, a, b),
    leanSettings: () => leanSettings(),
    // Edges another module makes (door pieces, lintels, light copies), by edge id.
    registerEdge,
    unregisterEdge,
    // An edge changed in place with no registerEdge call: strips are worked out again and wallProfile.edgesChanged fires.
    edgesChanged,
    // A module's answers about walls: { seesUnder(wallId), shadowsDoor(wallId, visionSource), countsForLean(wallId) }, and more (README).
    registerProvider,
    // Whether any module answered readsLightEdges with true.
    lightEdgesRead,
    debug
  };
}
