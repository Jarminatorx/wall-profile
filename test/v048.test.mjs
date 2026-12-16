// 0.4.8: walls Slow Doors looks under itself are left out of see-under.
import { createRequire } from "node:module";
import { Token, settings, wall, wallEdge, sweep, reach, ok, near, done, mods } from "./stubs.mjs";
globalThis.ClipperLib = createRequire(import.meta.url)("clipper-lib");
const { seeUnder } = await import("../see-under.js");
const S = await import("../shadow-strips.js");
const SD = await import("../compat/slow-doors.js");

const o = { x: 0, y: 0 };
const doorWall = wall("door1", 8, 108), other = wall("plain1", 8, 108);
const doorEdge = wallEdge(doorWall, -100, 200, 100, 200);
const plainEdge = wallEdge(other, 300, -100, 300, 100);

// Slow Doors without managesWall (before its update): see-under pushes both, as in 0.4.7
mods.set("slow-doors", { active: true, api: {} });
let poly = sweep(o, new Token(20), [doorEdge, plainEdge]);
seeUnder(poly);
ok(near(reach(o, 90, poly.edges), 200 * 20 / 12), "no managesWall: the closed door wall is pushed by see-under (x1.667)");
ok(SD.managesWall(doorEdge) === false, "no managesWall: nothing managed");

// With managesWall: the door wall is left as the height test (Slow Doors) gave it, the other is pushed
mods.set("slow-doors", { active: true, api: { managesWall: id => id === "door1" } });
poly = sweep(o, new Token(20), [doorEdge, plainEdge]);
seeUnder(poly);
ok(near(reach(o, 90, poly.edges), 200), "managed: the door wall is not pushed by Wall Profile");
ok(near(reach(o, 0, poly.edges), 300 * 20 / 12), "managed: a plain wall beside it still is");
ok(SD.managesWall(doorEdge) === true && SD.managesWall(plainEdge) === false, "managesWall by the edge's wall id");

// Slow Doors inactive or throwing: nothing managed
mods.set("slow-doors", { active: false, api: { managesWall: () => true } });
ok(SD.managesWall(doorEdge) === false, "Slow Doors off: nothing managed");
mods.set("slow-doors", { active: true, api: { managesWall: () => { throw new Error("x"); } } });
ok(SD.managesWall(doorEdge) === false, "managesWall throws: nothing managed");

// Strips still apply to a managed door wall (a low one, seen from above)
mods.set("slow-doors", { active: true, api: { managesWall: id => id === "low" } });
const low = wallEdge(wall("low", null, 3), -500, 200, 500, 200);
const token = new Token(6, 0);
const los = { origin: { ...o }, getBounds: () => ({ x: -2000, y: -2000, width: 4000, height: 4000 }), level: { id: "L9", elevation: { base: 0 } }, edges: new Set() };
los.level.edges = { getEdges: () => new Set([low]) };
const info = S.sourceInfo({ object: token, los, shape: { points: [] }, light: { points: [] }, hasActiveLayer: true });
ok(info.walls.length === 1 && near(info.walls[0].kFar, 2), "managed door wall: still throws its strip");
mods.delete("slow-doors");
done();
