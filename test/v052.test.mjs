// 0.5.2: Slow Doors doors that Wall Murals shadows for a viewer: no strips or
// token hiding from Wall Profile for that viewer; floorAt on the API.
import { createRequire } from "node:module";
import { Token, wallEdge, ok, near, done, mods } from "./stubs.mjs";
globalThis.ClipperLib = createRequire(import.meta.url)("clipper-lib");
const S = await import("../shadow-strips.js");
const SD = await import("../compat/slow-doors.js");
const { floorAt } = await import("../floor.js");

const DOOR = "AbCdEfGhIjKlMnOp";
ok(SD.doorWallId({ id: `slow-doors-${DOOR}-leafA` }) === DOOR && SD.doorWallId({ id: `slow-doors-${DOOR}-lintel1` }) === DOOR, "door wall id from a piece or lintel id");
ok(SD.doorWallId({ id: "x", slowDoorsPieceBounds: { wallId: "W" } }) === "W", "or from slowDoorsPieceBounds.wallId");
ok(SD.doorWallId({ id: "wall.abc" }) === null, "not a piece: none");

const o = { x: 0, y: 0 };
const piece = (name) => Object.assign(wallEdge(null, -50, 200, 50, 200, { id: `slow-doors-${DOOR}-${name}` }), { slowDoorsPieceBounds: { bottom: 0, top: 8 } });
const edges = [piece("leafA")];
function source(tokenId) {
  const los = { origin: { ...o }, getBounds: () => ({ x: -2000, y: -2000, width: 4000, height: 4000 }), level: { id: "L1", elevation: { base: 0 } }, edges: new Set(), config: {} };
  los.level.edges = { getEdges: () => new Set(edges) };
  const t = new Token(18, 0); t.id = tokenId;
  return { object: t, los, shape: { points: [] }, light: { points: [] }, hasActiveLayer: true };
}

let covers = () => false;
mods.set("penumbra-wall-murals", { active: true, api: { coversDoorSight: (id, src) => covers(id, src) } });
const viewer = source("viewer");
ok(S.sourceInfo(viewer).walls.length === 1, "murals not covering: the piece throws its strip");
covers = (id, src) => id === DOOR && src.object.id === "viewer";
const info = S.sourceInfo(viewer);
ok(info.walls.length === 0 && info.overhead.length === 0, "murals covering this door for this viewer: no strip, no token hiding (cache redone)");
ok(S.sourceInfo(source("other")).walls.length === 1, "another viewer: strips as before");
covers = () => false;
ok(S.sourceInfo(viewer).walls.length === 1, "murals' eye shadow off again: the strip is back");
covers = () => { throw new Error("x"); };
ok(S.sourceInfo(viewer).walls.length === 1, "murals failing: strips as before");
mods.get("penumbra-wall-murals").active = false;
covers = () => true;
ok(S.sourceInfo(viewer).walls.length === 1, "murals inactive: strips as before");
mods.delete("penumbra-wall-murals");

ok(floorAt({ source: { los: { level: { elevation: { base: 12 } } } } }) === 12, "floorAt({ source }): the level the sight is on");
ok(floorAt({ level: { elevation: { bottom: 5 } } }) === 5, "floorAt({ level }): base, else bottom");
done();
