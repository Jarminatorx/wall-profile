import { readFileSync } from "node:fs";
import { describe, it, expect } from "vitest";
import { findBreaches, growth, readSources } from "../../tools/dependency-rules.mjs";

const recorded = JSON.parse(readFileSync(new URL("./dependency-breaches.json", import.meta.url), "utf8"));

describe("the runtime files and the dependency rules of the architecture review", () => {
  // When a unit removes breaches, record the shorter list: node tools/dependency-rules.mjs > test/unit/dependency-breaches.json
  it("has no breach beyond the recorded list", () => {
    expect(growth(findBreaches(readSources()), recorded)).toEqual([]);
  });
});

describe("the rule checker", () => {
  const clean = { layers: [], parts: [], coreGlobals: [], compat: [], rawFlags: {}, wraps: {}, cycles: [], panelKit: [] };
  const breaches = sources => findBreaches({ "core/maths.js": "", "host/log.js": "", "height-model/eye.js": "", ...sources });

  it("accepts imports that run downward", () => {
    expect(breaches({
      "wall-profile.js": 'import "./api.js"; import "./ui/sheet.js"; import "./vision/strips.js";',
      "api.js": 'import "./height-model/eye.js";',
      "ui/sheet.js": 'import "../vision/strips.js"; import "../height-model/eye.js";',
      "vision/strips.js": 'import "../height-model/edges.js"; export * from "../core/maths.js"; import "clipper-lib";',
      "height-model/edges.js": 'import "./eye.js"; import "../compat/doors.js"; const load = () => import("../host/log.js");',
      "compat/doors.js": 'import "../host/log.js";'
    })).toEqual(clean);
  });

  it("rule 1: an import from a higher layer", () => {
    expect(breaches({ "host/gpu.js": 'import "../height-model/eye.js";' }).layers).toEqual(["host/gpu.js -> height-model/eye.js (host -> height-model)"]);
  });

  it("rule 2: a vision part imports a vision part", () => {
    expect(breaches({
      "vision/strips.js": 'import "./see-under.js"; import "../height-model/eye.js";',
      "vision/see-under.js": ""
    }).parts).toEqual(["vision/strips.js -> vision/see-under.js"]);
  });

  it("rule 3: a Foundry global in core/, and none where a local binding carries the name", () => {
    expect(breaches({
      "core/cut.js": "export const cut = (canvas, n) => canvas.width + Math.max(n, PIXI.VERSION) + game.x + globalThis.y; setTimeout(cut, 1);"
    }).coreGlobals).toEqual(["core/cut.js uses PIXI", "core/cut.js uses game", "core/cut.js uses globalThis"]);
  });

  it("rule 4: compat/ imported by any file but height-model/edges.js", () => {
    expect(breaches({
      "compat/doors.js": "",
      "height-model/edges.js": 'import "../compat/doors.js";',
      "vision/strips.js": 'import "../compat/doors.js";'
    }).compat).toEqual(["vision/strips.js -> compat/doors.js"]);
  });

  it("rule 5: every form of raw flag access, counted per file", () => {
    expect(breaches({
      "ui/sheet.js": [
        "const a = doc.flags[MODULE_ID]?.top;",
        'const b = doc?.flags?.["wall-profile"];',
        "doc.update({ flags: { [SCOPE]: { top: null } } });",
        'doc.getFlag(MODULE_ID, "top"); doc.setFlag("wall-profile", "top", 1);',
        "const c = `flags.${SCOPE}.top` + \"flags.-=wall-profile\";"
      ].join("\n"),
      "host/height-flags.js": "export const read = (doc, key) => doc.flags[SCOPE]?.[key];"
    }).rawFlags).toEqual({ "ui/sheet.js": 7 });
  });

  it("rule 6: libWrapper and prototype assignment outside host/lib-wrapper.js", () => {
    expect(breaches({
      "vision/strips.js": 'if (globalThis.libWrapper) libWrapper.register(); Mesh.prototype.draw = draw; Object.defineProperty(Mesh.prototype, "x", {});',
      "host/lib-wrapper.js": "libWrapper.register(); Mesh.prototype.draw = draw;"
    }).wraps).toEqual({ "vision/strips.js": 4 });
  });

  it("rule 7: a cycle, however long", () => {
    expect(breaches({
      "host/a.js": 'import "./b.js";',
      "host/b.js": 'import "./c.js";',
      "host/c.js": 'import "./a.js"; import "./d.js";',
      "host/d.js": ""
    }).cycles).toEqual(["host/a.js <-> host/b.js <-> host/c.js"]);
  });

  it("refuses a file with no layer and an import of no file", () => {
    expect(() => breaches({ "stray.js": "" })).toThrow(/no layer/);
    expect(() => breaches({ "host/a.js": 'import "./gone.js";' })).toThrow(/no runtime file/);
  });

  it("growth reports new entries and larger counts only", () => {
    const known = { ...clean, cycles: ["a.js <-> b.js"], rawFlags: { "a.js": 3 } };
    expect(growth({ ...clean, rawFlags: { "a.js": 2 } }, known)).toEqual([]);
    expect(growth({ ...clean, cycles: ["a.js <-> b.js", "c.js <-> d.js"], rawFlags: { "a.js": 4, "b.js": 1 } }, known)).toEqual([
      "5. Raw flags[MODULE_ID] access appears only in host/height-flags.js. a.js has 4 sites, 3 recorded",
      "5. Raw flags[MODULE_ID] access appears only in host/height-flags.js. b.js has 1 sites, 0 recorded",
      "7. No import cycles. c.js <-> d.js"
    ]);
  });

  it("rule 8: the panel kit's host outside ui/, and its foundry/ outside host/", () => {
    const kit = part => `import "../../node_modules/panel-kit/${part}/index.js";`;
    expect(breaches({ "core/schema.js": kit("lib"), "ui/sheet.js": kit("host") }).panelKit).toEqual([]);
    expect(breaches({ "host/art.js": kit("foundry"), "ui/sheet.js": kit("foundry") }).panelKit).toEqual(["ui/sheet.js -> ../../node_modules/panel-kit/foundry/index.js"]);
    expect(breaches({ "vision/strips.js": kit("host") }).panelKit).toEqual(["vision/strips.js -> ../../node_modules/panel-kit/host/index.js"]);
  });
});
