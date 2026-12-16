import { ok, near, done } from "./stubs.mjs";
const g = await import("../geometry.js");

ok(near(g.pushFactor(15, 0, 10), 3), "eye 15 under a wall bottom 10 over floor 0: k = 15 / 5 = 3");
ok(near(g.pushFactor(30, 5, 10), 25 / 20), "floor 5: k = (30 - 5) / (30 - 10)");
ok(g.pushFactor(10, 0, 10) === null, "eye at the bottom: no push (the wall blocks)");
ok(g.pushFactor(8, 0, 10) === null, "eye below the bottom: no push");
ok(g.pushFactor(15, 10, 10) === null, "bottom on the floor: no push");
ok(g.pushFactor(15, 0, -Infinity) === null && g.pushFactor(NaN, 0, 10) === null, "no bottom / no eye: no push");
const p = g.pushPoint({ x: 10, y: 10 }, { x: 20, y: 30 }, 3);
ok(p.x === 40 && p.y === 70, "a point pushed keeps its bearing from the viewer, k times as far");
ok(near(g.segmentDistance({ x: 0, y: 0 }, { x: -5, y: 7 }, { x: 5, y: 7 }), 7), "distance to a segment, middle");
ok(near(g.segmentDistance({ x: 0, y: 0 }, { x: 3, y: 4 }, { x: 9, y: 4 }), 5), "distance to a segment, end");
ok(near(g.farthestCorner({ x: 0, y: 0 }, { x: -10, y: -10, width: 40, height: 20 }), Math.hypot(30, 10)), "farthest corner of the bounds");
done();
