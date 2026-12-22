import { describe, it, expect, afterEach, vi } from "vitest";
import { createRequire } from "node:module";
import { Token, wall, wallEdge } from "./stubs.mjs";
globalThis.ClipperLib = createRequire(import.meta.url)("clipper-lib");
const S = await import("../../scripts/vision/shadow-strips.js");
const R = { ...await import("../../scripts/height-model/registry.js"), ...await import("../../scripts/host/edge-epoch.js") };
const E = await import("../../scripts/height-model/edges.js");
const { isPlainWall } = E;

const o = { x: 0, y: 0 };
function source(eye, edges) {
  const los = { origin: { ...o }, getBounds: () => ({ x: -2000, y: -2000, width: 4000, height: 4000 }), level: { id: "L1", elevation: { base: 0 } }, config: {} };
  los.level.edges = { getEdges: () => new Set(edges) };
  return { object: new Token(eye, 0), los, shape: { points: [] }, light: { points: [] }, hasActiveLayer: true };
}
const edge = (id, y = 200, extra = {}) => wallEdge(null, -50, y, 50, y, { id, ...extra });

afterEach(() => R.clearEdges());

describe("the edge registry", () => {
  it("keeps an edge's bounds by id, with no limit where none is given", () => {
    R.registerEdge("door-leaf", { bottom: null, top: 8, role: "piece", wallId: "W1" });
    expect(R.registeredEdge("door-leaf")).toEqual({ bottom: -Infinity, top: 8, role: "piece", wallId: "W1" });
  });
  it("forgets an unregistered edge", () => {
    R.registerEdge("door-leaf", { top: 8, role: "piece" });
    R.unregisterEdge("door-leaf");
    expect(R.registeredEdge("door-leaf")).toBeNull();
  });
  it("refuses an edge with no id or an unknown role", () => {
    expect(() => R.registerEdge("", { top: 8, role: "piece" })).toThrow(TypeError);
    expect(() => R.registerEdge("door-leaf", { top: 8, role: "funnel" })).toThrow(TypeError);
  });
  it("an edge registered as other is another module's, with its wall's bounds and no strip", () => {
    const w = wall("W1", undefined, 6);
    const e = wallEdge(w, -50, 200, 50, 200, { id: "funnel" });
    expect(isPlainWall(e)).toBe(true);
    R.registerEdge("funnel", { role: "other" });
    expect(isPlainWall(e)).toBe(false);
    expect(E.edgeRole(e)).toBe("other");
    expect(E.edgeBounds(e, null).top).toBe(6);
    expect(S.sourceInfo(source(10, [e])).walls).toEqual([]);
  });
  it("hands out bounds a caller cannot alter", () => {
    R.registerEdge("door-leaf", { top: 8, role: "piece" });
    expect(Object.isFrozen(R.registeredEdge("door-leaf"))).toBe(true);
  });
});

describe("the edge epoch", () => {
  it("advances on register, on unregister and on clear", () => {
    const start = R.edgeEpoch();
    R.registerEdge("a", { top: 8, role: "piece" });
    R.registerEdge("a", { top: 8, role: "piece" });
    R.unregisterEdge("a");
    R.registerEdge("b", { top: 8, role: "light" });
    R.clearEdges();
    expect(R.edgeEpoch()).toBe(start + 5);
  });
  it("stays when nothing was removed", () => {
    const start = R.edgeEpoch();
    R.unregisterEdge("never-registered");
    R.clearEdges();
    expect(R.edgeEpoch()).toBe(start);
  });
  it("tells its listeners of every change", () => {
    let told = 0;
    R.onEdgesChanged(() => told++);
    R.registerEdge("a", { top: 8, role: "piece" });
    R.edgesChanged();
    expect(told).toBe(2);
  });
  it("fires wallProfile.edgesChanged once a tick, however many edges changed", async () => {
    await Promise.resolve();
    const callAll = vi.spyOn(Hooks, "callAll");
    R.registerEdge("a", { top: 8, role: "piece" });
    R.registerEdge("b", { top: 8, role: "light" });
    R.edgesChanged();
    expect(callAll).not.toHaveBeenCalled();
    await Promise.resolve();
    expect(callAll.mock.calls).toEqual([["wallProfile.edgesChanged"]]);
    R.unregisterEdge("a");
    await Promise.resolve();
    expect(callAll).toHaveBeenCalledTimes(2);
    callAll.mockRestore();
  });
});

describe("registered edges in a viewer's strips", () => {
  const walls = (edges, eye = 10) => S.sourceInfo(source(eye, edges)).walls;

  it("a registered piece throws a strip like a wall of its bounds", () => {
    R.registerEdge("leaf", { bottom: null, top: 8, role: "piece", wallId: "W1" });
    const [strip] = walls([edge("leaf")]);
    expect(strip).toMatchObject({ id: "leaf", top: 8, bottom: -Infinity, piece: true, lintel: false });
    expect(strip.kFar).toBeNear(5);
  });
  it("a registered lintel is marked as one", () => {
    R.registerEdge("over", { bottom: 8, top: 20, role: "lintel", wallId: "W1" });
    expect(walls([edge("over")], 30)[0].lintel).toBe(true);
  });
  it("a registered light copy throws none", () => {
    R.registerEdge("copy", { bottom: 0, top: 8, role: "light" });
    expect(walls([edge("copy")])).toHaveLength(0);
  });
  it("a registered edge is no plain wall, whatever object it carries", () => {
    const owned = wallEdge(wall("owned", 0, 8), -50, 200, 50, 200);
    expect(isPlainWall(owned)).toBe(true);
    R.registerEdge("owned", { top: 8, role: "light" });
    expect(isPlainWall(owned)).toBe(false);
  });
  it("a registration makes the cached strips stale", () => {
    const edges = [edge("leaf")];
    R.registerEdge("leaf", { top: 8, role: "piece" });
    const viewer = source(10, edges);
    const before = S.sourceInfo(viewer);
    expect(S.sourceInfo(viewer)).toBe(before);
    edges[0] = edge("leaf", 300);
    R.registerEdge("leaf", { top: 8, role: "piece" });
    expect(S.sourceInfo(viewer).walls[0].a.y).toBe(300);
  });
});
