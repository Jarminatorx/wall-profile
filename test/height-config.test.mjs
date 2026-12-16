// The height fields in Foundry's windows (height-config.js), on a fake DOM
// holding the V14 14.371 fields each one is placed beside.
import { mods, settings, ok, done } from "./stubs.mjs";
mods.set("levels", { active: false });
globalThis.HTMLElement = class {};
globalThis.foundry.utils = { escapeHTML: s => s.replace(/</g, "&lt;") };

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

const C = await import("../height-config.js");

{
  const { root, added } = fakeRoot(["door"]);
  const wall = { flags: { "wall-height": { top: 10, bottom: null } } };
  ok(C.renderWallConfig(app(wall), root) && added.length === 1 && added[0].after === "door", "wall: heights after the door fieldset");
  ok(/name="flags.wall-height.top" value="10"/.test(added[0].html) && /name="flags.wall-height.bottom" value=""/.test(added[0].html), "wall: top 10, bottom blank (no limit)");
  ok(C.renderWallConfig(app(wall), root) === false && added.length === 1, "wall: not added twice on re-render");
}
{
  canvas.scene.flags["wall-height"] = { advancedVision: false };
  const { root, added } = fakeRoot(["door"]);
  ok(C.renderWallConfig(app({ flags: {} }), root) === false && !added.length, "Advanced Vision off: no wall heights");
  canvas.scene.flags["wall-height"] = {};
}
{
  const { root, added } = fakeRoot(["walls", "elevation"]);
  const light = { flags: { levels: { rangeTop: 15 } }, parent: { grid: { units: "ft" } } };
  ok(C.renderAmbientLightConfig(app(light), root), "light: fields added");
  ok(added[0].after === "walls" && /advancedLighting" +disabled/.test(added[0].html.replace(/ checked/, "")), "light: Advanced Lighting after Walls, disabled while on everywhere");
  ok(added[1].after === "elevation" && /name="flags.levels.rangeTop" value="15"/.test(added[1].html) && /\(ft\)/.test(added[1].html), "light: Range Top after Elevation, in scene units");
  settings.advancedLighting = false;
  const again = fakeRoot(["walls", "elevation"]);
  C.renderAmbientSoundConfig(app({ flags: { "wall-height": { advancedLighting: true } } }), again.root);
  ok(/advancedLighting" checked>/.test(again.added[0].html), "sound: its own Advanced Lighting ticked and editable");
  delete settings.advancedLighting;
}
{
  mods.get("levels").active = true;
  const { root, added } = fakeRoot(["walls", "elevation"]);
  C.renderAmbientLightConfig(app({ flags: {} }), root);
  ok(added.length === 1, "Levels active: Range Top left to it");
  mods.get("levels").active = false;
}
{
  const { root, added } = fakeRoot(["lockRotation"]);
  const token = { elevation: 0, flags: { "wall-height": { tokenHeight: 4 } } };
  ok(C.renderTokenConfig(app(token, { token }), root) && /name="flags.wall-height.tokenHeight" value="4"/.test(added[0].html), "token: Token Height after Lock Rotation");
  const proto = fakeRoot(["lockRotation"]);
  C.renderTokenConfig(app(undefined, { token: { flags: {} } }), proto.root);
  ok(/tokenHeight" value="" placeholder="ENHANCEDWALLHEIGHT.Heights.Automatic"/.test(proto.added[0].html), "prototype token: blank, Automatic");
  const placed = fakeRoot(["lockRotation"]);
  const doc = { elevation: 2, flags: {} };
  doc.object = { losHeight: 6.45, document: doc };
  C.renderTokenConfig(app(doc), placed.root);
  ok(/class="hint"/.test(placed.added[0].html), "placed token: eye height hint");
}
{
  const { root, added } = fakeRoot(["environment.globalLight.enabled"]);
  ok(C.renderSceneConfig(app({ flags: {} }), root) && /advancedVision" checked/.test(added[0].html), "scene: Advanced Vision, on by default");
  const off = fakeRoot(["environment.globalLight.enabled"]);
  C.renderSceneConfig(app({ flags: { "wall-height": { advancedVision: false } } }), off.root);
  ok(/advancedVision">/.test(off.added[0].html), "scene: off when the scene says so");
}
ok(C.renderWallConfig(app({ flags: {} }), fakeRoot([]).root) === false, "no anchor: nothing added, no error");
done();
