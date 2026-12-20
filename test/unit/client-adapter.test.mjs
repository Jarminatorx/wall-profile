import { readFileSync } from "node:fs";
import { describe, it, expect, afterEach } from "vitest";
import { mods, wall, wallEdge, Token } from "./stubs.mjs";
import { findBreaches } from "../../tools/dependency-rules.mjs";
const { makeApi } = await import("../../scripts/api.js");
const R = await import("../../scripts/height-model/registry.js");
const adapter = await import("../../client/wall-profile-adapter.js");

const api = makeApi();
const source = readFileSync(new URL("../../client/wall-profile-adapter.js", import.meta.url), "utf8");

afterEach(() => {
  mods.set("wall-profile", {});
  R.clearEdges();
});

describe("the adapter clients vendor", () => {
  it("names only functions the api has", () => {
    const asked = [];
    mods.set("wall-profile", { api: new Proxy({}, { get: (_, name) => { asked.push(name); return () => {}; } }) });
    const hooks = [];
    globalThis.Hooks = { on: name => hooks.push(name) };
    for (const fn of Object.values(adapter)) fn();
    expect(asked.filter(name => typeof api[name] !== "function")).toEqual([]);
    expect(asked).toHaveLength(Object.keys(adapter).length - 1);
    expect(hooks).toEqual(["wallProfile.defaultWallHeightChanged"]);
  });
  it("asks for the api at each call, so it may load before Wall Profile's init", () => {
    expect(() => adapter.heightsApply()).toThrow();
    mods.set("wall-profile", { api });
    expect(adapter.heightsApply()).toBe(true);
  });
  it("passes arguments and answers through", () => {
    mods.set("wall-profile", { api });
    const edge = wallEdge(wall("w", 2, 10), 0, 0, 100, 0);
    adapter.registerEdge("leaf", { bottom: 0, top: 8, role: "piece", wallId: "w" });
    expect(adapter.edgeBounds(wallEdge(null, 0, 0, 1, 0, { id: "leaf" }))).toEqual({ bottom: 0, top: 8 });
    expect(adapter.edgeBounds(edge)).toEqual({ bottom: 2, top: 10 });
    expect(adapter.getWallBounds(edge.object)).toEqual({ bottom: 2, top: 10 });
    expect(adapter.sweepBounds(edge.object)).toEqual({ bottom: 2, top: 10 });
    expect(adapter.blocks({ b: 5, t: 5 }, adapter.edgeBounds(edge))).toBe(true);
    expect(adapter.eye(new Token(11, 5))).toBe(11);
    expect(adapter.floorAt({ level: { elevation: { base: 7 } } })).toBe(7);
    expect(adapter.heightsChanged(adapter.wallBoundsUpdate(0, 8))).toBe(true);
  });
  it("stands alone: no import, and no global but game and Hooks", () => {
    const found = findBreaches({ "core/adapter.js": source });
    expect(found.coreGlobals).toEqual(["core/adapter.js uses Hooks", "core/adapter.js uses game"]);
    expect(source).not.toMatch(/\bimport\b[^.]*from/);
  });
});
