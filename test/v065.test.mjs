// 0.6.5: one lean point per eye, every wall seen from it.
import { createRequire } from "node:module";
import { Token, wall, wallEdge, ok, near, done, settings, mods } from "./stubs.mjs";
globalThis.ClipperLib = createRequire(import.meta.url)("clipper-lib");
const S = await import("../shadow-strips.js");
const L = await import("../lean.js");

canvas.dimensions = { size: 100, distance: 5 };   // 20 px a foot
const token = Object.assign(new Token(19.5, 0), { id: "t", w: 100, h: 100 });
function source(edges, o = { x: 0, y: 0 }) {
  const los = { origin: { ...o }, getBounds: () => ({ x: -3000, y: -3000, width: 6000, height: 6000 }), level: { id: `L${Math.random()}`, elevation: { base: 0 } }, edges: new Set(), config: {} };
  los.level.edges = { getEdges: () => new Set(edges) };
  return { object: token, los, shape: { points: [] }, light: { points: [] }, hasActiveLayer: true };
}

// Two 12 ft walls on one line, meeting at (0, 60): the token's centre is beside the corner.
const left = wallEdge(wall("L", 0, 12), -400, 60, 0, 60), right = wallEdge(wall("R", 0, 12), 0, 60, 400, 60);
let info = S.sourceInfo(source([left, right], { x: 30, y: 0 }));
ok(info.walls.length === 2 && near(info.walls[0].v.x, info.walls[1].v.x) && near(info.walls[0].v.y, info.walls[1].v.y), "two walls meeting at a corner: both seen from the same point");
ok(info.lean && near(info.lean.y, info.walls[0].v.y) && info.lean.y > 30, "that point leans toward them");

// One wall: as before (straight toward it, faded)
info = S.sourceInfo(source([wallEdge(wall("one", null, 3), -500, 60, 500, 60)]));
const per = L.leanToward({ x: 0, y: 0 }, { x: -500, y: 60 }, { x: 500, y: 60 }, 40);
ok(near(info.lean.x, per.x) && near(info.lean.y, per.y), "one wall: the same lean as 0.6.4");

// Two walls on opposite sides, as near: no lean
info = S.sourceInfo(source([wallEdge(wall("n", null, 3), -500, -60, 500, -60), wallEdge(wall("s", null, 3), -500, 60, 500, 60)]));
ok(near(info.lean.x, 0) && near(info.lean.y, 0), "between two low walls: no lean");

// The point stays on the token's side of every wall
const v = L.vantageFor({ x: 0, y: 0 }, { x: 0, y: 40 }, { x: -50, y: 20 }, { x: 50, y: 20 });
ok(v.y < 20 && v.y > 18, "a wall between the centre and the point: stops 1 px short of it");
ok(L.vantageFor({ x: 0, y: 0 }, { x: 0, y: 40 }, { x: -50, y: 60 }, { x: 50, y: 60 }).y === 40, "otherwise the point itself");

// A Murals wall casting the eye shadow counts for the lean, with no strip of ours
mods.set("penumbra-wall-murals", { active: true, api: { castsEyeShadow: id => id === "M" } });
const mural = wallEdge(wall("M", 1, 11), -500, 60, 500, 60, { sight: 0 });
info = S.sourceInfo(source([mural]));
ok(info.walls.length === 0 && info.lean.y > 30, "a mural wall: no strip from Wall Profile, but the eye leans toward it");
mods.delete("penumbra-wall-murals");

// Murals' api throwing: reported once, and its walls simply don't count
{
  mods.set("penumbra-wall-murals", { active: true, api: { castsEyeShadow: () => { throw new Error("broken"); } } });
  const errors = [], error = console.error;
  console.error = (...a) => errors.push(a);
  info = S.sourceInfo(source([wallEdge(wall("M2", 1, 11), -500, 60, 500, 60, { sight: 0 })]));
  S.sourceInfo(source([wallEdge(wall("M3", 1, 11), -500, 60, 500, 60, { sight: 0 })]));
  console.error = error;
  ok(info.walls.length === 0 && errors.length === 1 && /castsEyeShadow failed/.test(errors[0][0]), "Murals' castsEyeShadow throwing: reported once, the wall leaves the lean alone");
  mods.delete("penumbra-wall-murals");
}

// The API with no wall: the eye's point
const { eyeLean } = S;
const src = source([wallEdge(wall("api", null, 3), -500, 60, 500, 60)]);
const p = eyeLean(src);
ok(p && p.y > 30, "leanPoint(source) with no wall: the eye's one point");
settings.lean = false;
const q = eyeLean(source([wallEdge(wall("api2", null, 3), -500, 60, 500, 60)]));
ok(q && near(q.x, 0) && near(q.y, 0), "Lean off: the centre");
delete settings.lean;
done();
