// The height fields in Foundry's windows (height-config.js), on a fake DOM
// holding the V14 14.371 fields each one is placed beside.
import { describe, it, expect } from "vitest";
import "./stubs.mjs";

// Fields by name; insertAdjacentHTML records the names it adds.
function fakeRoot(names) {
  const present = new Set(names);
  const added = [];
  const node = label => ({
    closest: () => ({
      insertAdjacentHTML: (where, html) => {
        for (const m of html.matchAll(/name="([^"]+)"/g)) present.add(m[1]);
        added.push({ after: label, html });
      }
    })
  });
  const root = Object.assign(new HTMLElement(), {
    querySelector: sel => {
      const name = /\[name="([^"]+)"\]/.exec(sel)?.[1];
      return name && present.has(name) ? node(name) : null;
    }
  });
  return { root, added };
}
const app = (document, extra = {}) => ({ document, setPosition() {}, ...extra });

const C = await import("../../scripts/ui/height-config.js");

describe("sound config", () => {
  const sound = { flags: { "wall-profile": { rangeTop: 15 } }, parent: { grid: { units: "ft" } } };
  it("Range Top after Elevation, in scene units, once", () => {
    const { root, added } = fakeRoot(["walls", "elevation"]);
    expect(C.renderAmbientSoundConfig(app(sound), root)).toBe(true);
    expect(C.renderAmbientSoundConfig(app(sound), root)).toBe(false);
    expect(added).toHaveLength(1);
    expect(added[0].after).toBe("elevation");
    expect(added[0].html).toMatch(/\(ft\).*name="flags.wall-profile.rangeTop" value="15"/);
  });
  it("nothing where the scene's Advanced Vision is off", () => {
    canvas.scene.flags["wall-profile"] = { advancedVision: false };
    try {
      expect(C.renderAmbientSoundConfig(app(sound), fakeRoot(["elevation"]).root)).toBe(false);
    } finally {
      canvas.scene.flags["wall-profile"] = {};
    }
  });
});

describe("token config", () => {
  it("token: Token Height after Lock Rotation", () => {
    const { root, added } = fakeRoot(["lockRotation"]);
    const token = { elevation: 0, flags: { "wall-profile": { tokenHeight: 4 } } };
    expect(C.renderTokenConfig(app(token, { token }), root)).toBeTruthy();
    expect(added[0].html).toMatch(/name="flags.wall-profile.tokenHeight" value="4"/);
  });
  it("prototype token: blank, Automatic", () => {
    const proto = fakeRoot(["lockRotation"]);
    C.renderTokenConfig(app(undefined, { token: { flags: {} } }), proto.root);
    expect(proto.added[0].html).toMatch(/tokenHeight" value="" placeholder="WALLPROFILE.Heights.Automatic"/);
  });
  it("placed token: eye height hint", () => {
    const placed = fakeRoot(["lockRotation"]);
    const doc = { elevation: 2, flags: { "wall-profile": { tokenHeight: 4 } } };
    doc.object = { document: doc };
    C.renderTokenConfig(app(doc), placed.root);
    expect(placed.added[0].html).toMatch(/class="hint"/);
  });
  it("token not on the canvas: no hint", () => {
    const unplaced = fakeRoot(["lockRotation"]);
    C.renderTokenConfig(app({ elevation: 2, flags: {} }), unplaced.root);
    expect(unplaced.added[0].html).not.toMatch(/class="hint"/);
  });
});

describe("scene config", () => {
  it("scene: Advanced Vision, on by default", () => {
    const { root, added } = fakeRoot(["environment.globalLight.enabled"]);
    expect(C.renderSceneConfig(app({ flags: {} }), root)).toBeTruthy();
    expect(added[0].html).toMatch(/advancedVision" checked/);
  });
  it("scene: off when the scene says so", () => {
    const off = fakeRoot(["environment.globalLight.enabled"]);
    C.renderSceneConfig(app({ flags: { "wall-profile": { advancedVision: false } } }), off.root);
    expect(off.added[0].html).toMatch(/advancedVision">/);
  });
});
