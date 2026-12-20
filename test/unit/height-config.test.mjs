// The height fields in Foundry's windows (height-config.js), on a fake DOM
// holding the V14 14.371 fields each one is placed beside.
import { describe, it, expect } from "vitest";
import { settings } from "./stubs.mjs";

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

describe("wall config", () => {
  const { root, added } = fakeRoot(["door"]);
  const wall = { flags: { "wall-profile": { top: 10, bottom: null } } };
  it("wall: heights after the door fieldset", () => {
    expect(C.renderWallConfig(app(wall), root)).toBeTruthy();
    expect(added).toHaveLength(1);
    expect(added[0].after).toBe("door");
  });
  it("wall: top 10, bottom blank (no limit)", () => {
    expect(added[0].html).toMatch(/name="flags.wall-profile.top" value="10"/);
    expect(added[0].html).toMatch(/name="flags.wall-profile.bottom" value=""/);
  });
  it("wall: not added twice on re-render", () => {
    expect(C.renderWallConfig(app(wall), root)).toBe(false);
    expect(added).toHaveLength(1);
  });
  it("Advanced Vision off: no wall heights", () => {
    canvas.scene.flags["wall-profile"] = { advancedVision: false };
    try {
      const off = fakeRoot(["door"]);
      expect(C.renderWallConfig(app({ flags: {} }), off.root)).toBe(false);
      expect(off.added).toHaveLength(0);
    } finally {
      canvas.scene.flags["wall-profile"] = {};
    }
  });
  it("no anchor: nothing added, no error", () => {
    expect(C.renderWallConfig(app({ flags: {} }), fakeRoot([]).root)).toBe(false);
  });
});

describe("light and sound config", () => {
  const { root, added } = fakeRoot(["walls", "elevation"]);
  const light = { flags: { "wall-profile": { rangeTop: 15 } }, parent: { grid: { units: "ft" } } };
  it("light: fields added", () => {
    expect(C.renderAmbientLightConfig(app(light), root)).toBeTruthy();
  });
  it("light: Advanced Lighting after Walls, disabled while on everywhere", () => {
    expect(added[0].after).toBe("walls");
    expect(added[0].html.replace(/ checked/, "")).toMatch(/advancedLighting" +disabled/);
  });
  it("light: Range Top after Elevation, in scene units", () => {
    expect(added[1].after).toBe("elevation");
    expect(added[1].html).toMatch(/name="flags.wall-profile.rangeTop" value="15"/);
    expect(added[1].html).toMatch(/\(ft\)/);
  });
  it("sound: its own Advanced Lighting ticked and editable", () => {
    settings.advancedLighting = false;
    try {
      const again = fakeRoot(["walls", "elevation"]);
      C.renderAmbientSoundConfig(app({ flags: { "wall-profile": { advancedLighting: true } } }), again.root);
      expect(again.added[0].html).toMatch(/advancedLighting" checked>/);
    } finally {
      delete settings.advancedLighting;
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
