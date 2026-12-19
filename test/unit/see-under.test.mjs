// (1) Seeing under raised walls: the per-viewer push in the sight sweep.
import { describe, it, expect, beforeAll } from "vitest";
import { Edge, Token, AmbientLight, settings, wall, wallEdge, sweep, reach } from "./stubs.mjs";
const { seeUnder, identifyEdgesWrapper, sweepEye } = await import("../../see-under.js");

const o = { x: 0, y: 0 };
// A raised partition 200 px straight ahead (+y), bottom 10, top 20; floor 0.
const W = wall("w1", 10, 20);
const shared = wallEdge(W, -100, 200, 100, 200);
const sharedA = { ...shared.a }, sharedB = { ...shared.b };
let poly = sweep(o, new Token(15), [shared]);

describe("eye inside the band, above the bottom: sees under to k x distance", () => {
  it("the height test keeps the wall for an eye inside its band", () => {
    expect(poly.edges.size).toBe(1);
  });
  it("before: the wall stops sight at 200", () => {
    expect(reach(o, 90, poly.edges)).toBeNear(200);
  });
  it("eye 15: the wall is moved", () => {
    expect(seeUnder(poly)).toBe(1);
  });
  it("eye 15, bottom 10, floor 0: sees the floor out to 3 x 200 = 600", () => {
    expect(reach(o, 90, poly.edges)).toBeNear(600);
  });
  it("a slanted line of sight under the wall also reaches 3 x its distance", () => {
    const slant = Math.atan2(200, 80) * 180 / Math.PI, d = Math.hypot(80, 200);
    expect(reach(o, slant, poly.edges)).toBeNear(3 * d);
  });
  it("nothing added off to the side (the push keeps the wall's bearings)", () => {
    expect(reach(o, 0, poly.edges)).toBe(Infinity);
  });
  it("the moved edge keeps id, wall, senses and direction", () => {
    const moved = [...poly.edges][0];
    expect(moved.id).toBe("w1");
    expect(moved.object).toBe(W);
    expect(moved.sight).toBe(20);
    expect(moved.move).toBe(20);
    expect(moved.direction).toBe(shared.direction);
  });
  it("the shared edge is never touched", () => {
    expect(shared.a.x).toBe(sharedA.x);
    expect(shared.a.y).toBe(sharedA.y);
    expect(shared.b.x).toBe(sharedB.x);
    expect(shared.b.y).toBe(sharedB.y);
  });
  it("eye 18: 2.25 x 200, nearer as the eye rises", () => {
    poly = sweep(o, new Token(18), [shared]); seeUnder(poly);
    expect(reach(o, 90, poly.edges)).toBeNear(200 * 18 / 8);
  });
});

describe("eye below the bottom, at the bottom, above the top", () => {
  it("eye 8 below the bottom 10: the height test drops the wall, nothing for us to do", () => {
    poly = sweep(o, new Token(8), [shared]);
    expect(poly.edges.size).toBe(0);
    expect(seeUnder(poly)).toBe(0);
  });
  it("eye below the bottom never pushes", () => {
    poly = sweep(o, new Token(8), []); poly.edges.add(shared.clone());
    expect(seeUnder(poly)).toBe(0);
    expect(reach(o, 90, poly.edges)).toBeNear(200);
  });
  it("eye at the bottom: the height test's result", () => {
    poly = sweep(o, new Token(10), [shared]);
    expect(seeUnder(poly)).toBe(0);
    expect(reach(o, 90, poly.edges)).toBeNear(200);
  });
  it("eye above the top: the height test's own result", () => {
    poly = sweep(o, new Token(25), [shared]);
    expect(poly.edges.size).toBe(0);
    expect(seeUnder(poly)).toBe(0);
  });
});

describe("Advanced Vision off / module off: untouched", () => {
  it("Advanced Vision off: untouched (the wall blocks at every height)", () => {
    canvas.scene.flags["wall-profile"] = { advancedVision: false };
    poly = sweep(o, new Token(15), [shared]);
    expect(seeUnder(poly)).toBe(0);
    expect(reach(o, 90, poly.edges)).toBeNear(200);
  });
  it("world setting off: untouched", () => {
    canvas.scene.flags["wall-profile"] = { advancedVision: true };
    settings.enabled = false;
    try {
      poly = sweep(o, new Token(15), [shared]);
      expect(seeUnder(poly)).toBe(0);
    } finally {
      settings.enabled = true;
    }
  });
});

describe("only a token's sight sweep", () => {
  it("movement sweep: untouched", () => {
    poly = sweep(o, new Token(15), [shared], { type: "move" });
    expect(seeUnder(poly)).toBe(0);
  });
  it("light sweep: untouched", () => {
    poly = sweep(o, new Token(15), [shared], { type: "light" });
    expect(seeUnder(poly)).toBe(0);
  });
  it("a sight sweep from something that isn't a token: untouched", () => {
    const lamp = new AmbientLight(15);
    poly = sweep(o, lamp, [shared]);
    expect(seeUnder(poly)).toBe(0);
  });
  it("the eye is the sweep's span", () => {
    expect(sweepEye(sweep(o, new Token(15), [shared]))).toBe(15);
  });
});

describe("edges we leave alone", () => {
  const leftAlone = [
    ["Slow Doors id", wallEdge(W, -100, 200, 100, 200, { id: "slow-doors-lintel-1" })],
    ["Slow Doors piece bounds", Object.assign(wallEdge(W, -100, 200, 100, 200), { slowDoorsPieceBounds: { bottom: 10, top: 20 } })],
    ["Slow Doors reveal", Object.assign(wallEdge(W, -100, 200, 100, 200), { slowDoorsReveal: {} })],
    ["Slow Doors light", Object.assign(wallEdge(W, -100, 200, 100, 200), { slowDoorsLight: true })],
    ["Penumbra heightBounds", Object.assign(wallEdge(W, -100, 200, 100, 200), { heightBounds: { bottom: 10, top: 20 } })],
    ["limited sight", wallEdge(W, -100, 200, 100, 200, { sight: 10 })],
    ["no wall (boundary / Heightmaps edge)", wallEdge(null, -100, 200, 100, 200, { id: "heightmap-elevation:sight:0" })]
  ];
  // Foundry's sweep clones drop markers but keep the id: markers checked on the
  // edge itself, ids on clones too.
  for (const [name, e] of leftAlone)
    it(`left alone: ${name}`, () => {
      poly = sweep(o, new Token(15), []); poly.edges.add(e.id?.startsWith("slow-doors-") ? e.clone() : e);
      expect(seeUnder(poly)).toBe(0);
      expect(reach(o, 90, poly.edges)).toBeNear(200);
    });
});

describe("walls with no raised bottom", () => {
  for (const [name, b] of [["no bottom", null], ["bottom on the floor", 0], ["sunk below the floor", -5]])
    it(`${name}: nothing to see under`, () => {
      const w = wall(`w-${name}`, b, 20);
      poly = sweep(o, new Token(15), [wallEdge(w, -100, 200, 100, 200)]);
      expect(seeUnder(poly)).toBe(0);
    });
});

describe("crossings: the pushed wall crosses a side wall that runs away from the viewer", () => {
  const side = wallEdge(wall("w2", null, null), 50, 100, 50, 900);
  let movedEdge, sideCopy;
  beforeAll(() => {
    Edge.identifyEdgeIntersections([shared, side], "L1");   // what CanvasEdges knows: they cross at (50, 200)
    poly = sweep(o, new Token(15), [shared, side]);
    seeUnder(poly);
    movedEdge = [...poly.edges].find(e => e.id === "w1"); sideCopy = [...poly.edges].find(e => e.id === "w2");
  });
  it("the pushed wall's crossing with the side wall is known to the sweep", () => {
    const xs = movedEdge.intersections.L1 ?? [];
    expect(xs).toHaveLength(1);
    expect(xs[0].edge.id).toBe("w2");
    expect(xs[0].intersection.x).toBeNear(50);
    expect(xs[0].intersection.y).toBeNear(600);
  });
  it("the side wall's copy: the old crossing at y 200 gone, the new one at 600", () => {
    const sx = sideCopy.intersections.L1 ?? [];
    expect(sx).toHaveLength(1);
    expect(sx[0].intersection.y).toBeNear(600);
  });
  it("the shared edges' crossings are untouched", () => {
    expect(side.intersections.L1).toHaveLength(1);
    expect(side.intersections.L1[0].intersection.y).toBeNear(200);
    expect(shared.intersections.L1[0].intersection.y).toBeNear(200);
  });
  it("under the raised wall toward the side wall: the side wall still stops sight", () => {
    expect(reach(o, Math.atan2(400, 60) * 180 / Math.PI, poly.edges)).toBeNear(Math.hypot(50, 50 * 400 / 60));
  });

  describe("several walls moved: only theirs worked out again, all of them right", () => {
    let callsBefore;
    it("40 moved: only the moved walls' crossings worked out (no full pass)", () => {
      shared.intersections = {}; side.intersections = {};
      const many = Array.from({ length: 40 }, (_, i) => wallEdge(wall(`m${i}`, 10, 20), -100 + i * 2, 200, 100 + i * 2, 200 + i));
      callsBefore = Edge.calls.length;
      poly = sweep(o, new Token(15), [...many, side]);
      expect(seeUnder(poly)).toBe(40);
      expect(Edge.calls).toHaveLength(callsBefore);
    });
    it("and the side wall's copy knows all 40 new crossings", () => {
      expect([...poly.edges].find(e => e.id === "w2").intersections.L1).toHaveLength(40);
    });
    it("the local crossings match Foundry's full pass", () => {
      const summary = () => [...poly.edges].find(e => e.id === "m5").intersections.L1.map(x => `${x.edge.id}@${x.intersection.x.toFixed(3)},${x.intersection.y.toFixed(3)}`).sort().join(" ");
      const local = summary();
      Edge.identifyEdgeIntersections(poly.edges, "L1");
      expect(local).toBe(summary());
    });
    // Very many: the whole sweep's crossings in one go, on its level.
    it("1300 moved: one full crossing pass on the sweep's level", () => {
      const lots = Array.from({ length: 1300 }, (_, i) => wallEdge(wall(`n${i}`, 10, 20), -100 + i * 0.1, 200, 100 + i * 0.1, 200 + i * 0.01));
      callsBefore = Edge.calls.length;
      poly = sweep(o, new Token(15), lots);
      expect(seeUnder(poly)).toBe(1300);
      expect(Edge.calls).toHaveLength(callsBefore + 1);
      expect(Edge.calls.at(-1).level).toBe("L1");
    });
    it("straight on, still 600", () => {
      expect(reach(o, 90, poly.edges)).toBeNear(600);
    });
  });
});

describe("pushed past everything the sweep can see: dropped", () => {
  it("an eye just above the bottom sees the floor right out of the sweep's bounds: edge dropped", () => {
    poly = sweep(o, new Token(10.001), [shared], { box: { x: -500, y: -500, width: 1000, height: 1000 } });
    expect(seeUnder(poly)).toBe(1);
    expect(poly.edges.size).toBe(0);
  });
});

describe("the wrapper always calls through and never throws", () => {
  it("WRAPPER: calls through, returns its result, then pushes", () => {
    poly = sweep(o, new Token(15), [shared]);
    let called = 0;
    const r = identifyEdgesWrapper.call(poly, () => { called++; return "core"; });
    expect(called).toBe(1);
    expect(r).toBe("core");
    expect(reach(o, 90, poly.edges)).toBeNear(600);
  });
  it("a failure inside leaves the sweep as the height test left it", () => {
    const broken = { origin: o, config: { type: "sight" }, get edges() { throw new Error("boom"); } };
    expect(() => identifyEdgesWrapper.call(broken, () => 1)).not.toThrow();
  });
});
