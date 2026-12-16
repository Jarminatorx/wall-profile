// 0.5.0: wall heights from the canvas wheel; outlines for every token.
import { settings, mods, ok, done } from "./stubs.mjs";
const hooks = {}; globalThis.Hooks ??= { on: (n, f) => (hooks[n] ??= []).push(f) };
const WS = await import("../wall-scroll.js");
const { stepBounds } = WS;
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// --- stepping
ok(same(stepBounds({ bottom: 8, top: 20 }, "top", 2, 0), { bottom: 8, top: 22 }), "top up two");
ok(same(stepBounds({ bottom: 8, top: 20 }, "top", -15, 0), { bottom: 8, top: 8 }), "top stops at the bottom");
ok(same(stepBounds({ bottom: -Infinity, top: Infinity }, "top", -1, 0), { bottom: -Infinity, top: 10 }), "no-limit top, first notch down: 10 above the floor");
ok(same(stepBounds({ bottom: 8, top: Infinity }, "top", -3, 0), { bottom: 8, top: 16 }), "no-limit top over a raised bottom: from 10 above it");
ok(same(stepBounds({ bottom: 8, top: Infinity }, "top", 2, 0), { bottom: 8, top: Infinity }), "no-limit top, up: stays");
ok(same(stepBounds({ bottom: -Infinity, top: 20 }, "bottom", 1, 0), { bottom: 0, top: 20 }), "no-limit bottom, first notch up: on the floor");
ok(same(stepBounds({ bottom: -Infinity, top: 20 }, "bottom", 3, 10), { bottom: 12, top: 20 }), "...from the level's floor");
ok(same(stepBounds({ bottom: 1, top: 20 }, "bottom", -2, 0), { bottom: -Infinity, top: 20 }), "bottom down past the floor: no limit again");
ok(same(stepBounds({ bottom: -5, top: 20 }, "bottom", 1, 0), { bottom: -4, top: 20 }), "a bottom already below the floor moves normally");
ok(same(stepBounds({ bottom: 18, top: 20 }, "bottom", 5, 0), { bottom: 20, top: 20 }), "bottom stops at the top");
ok(same(stepBounds({ bottom: 0.1, top: 20.2 }, "top", -1, 0), { bottom: 0.1, top: 19.2 }), "no float noise");

// --- the wheel
const saved = [];
const sharedScene = { updateEmbeddedDocuments: async (t, u) => saved.push([t, u]) };
function wallFor(id, bottom, top, { controlled = false, canEdit = true } = {}) {
  const label = { name: "wall-height-text", text: "" };
  const scene = sharedScene;
  return { controlled, line: { children: [label] }, label,
    document: { id, parent: scene, flags: { "wall-profile": { bottom, top } }, canUserModify: () => canEdit } };
}
const view = { id: "board" };
const a = wallFor("a", 8, 20, { controlled: true }), b = wallFor("b", null, 30, { controlled: true }), c = wallFor("c", 0, 10);
globalThis.canvas = { ready: true, scene: { flags: {} }, level: { elevation: { base: 0 } }, app: { view }, walls: { active: true, hover: a, controlled: [a, b] } };
let stopped = 0;
const wheel = (o) => ({ target: view, deltaX: 0, deltaY: 0, deltaMode: 0, shiftKey: false, altKey: false, ctrlKey: false, metaKey: false, preventDefault() {}, stopImmediatePropagation() { stopped++; }, ...o });

ok(WS.onWheel(wheel({ deltaY: -100 })) === false, "no modifier: Foundry's zoom");
ok(WS.onWheel(wheel({ deltaY: -100, shiftKey: true })) === true && stopped === 1, "Shift + wheel over a hovered wall: taken");
ok(a.label.text === "21 / 8" && b.label.text === "31 / -Inf", "both selected walls' tops up one, labels at once");
WS.onWheel(wheel({ deltaY: 100, altKey: true }));
ok(a.label.text === "21 / 7" && b.label.text === "31 / -Inf", "Alt + wheel: bottoms (a no-limit bottom scrolled down stays)");
WS.onWheel(wheel({ deltaY: -30, shiftKey: true }));
ok(a.label.text === "21 / 7", "a small trackpad nudge: no step yet");
WS.onWheel(wheel({ deltaY: -70, shiftKey: true }));
ok(a.label.text === "22 / 7", "...until a notch's worth adds up");
WS.onWheel(wheel({ deltaX: -100, shiftKey: true }));
ok(a.label.text === "23 / 7", "Shift turning the wheel sideways still counts");
await WS.save();
const updates = saved.at(-1)?.[1] ?? [];
ok(saved.length === 1 && updates.length === 2 && updates.find(u => u._id === "a")["flags.wall-profile.top"] === 23 && updates.find(u => u._id === "a")["flags.wall-profile.bottom"] === 7, "one save for both walls, in Wall Profile's flags");
ok(updates.find(u => u._id === "b")["flags.wall-profile.bottom"] === null, "no limit saved as null");

canvas.walls.hover = c;
WS.onWheel(wheel({ deltaY: -100, shiftKey: true }));
ok(c.label.text === "11 / 0" && a.label.text === "23 / 7", "hovering an unselected wall: only that wall");
await WS.save();
canvas.walls.hover = wallFor("d", 0, 10, { canEdit: false });
ok(WS.onWheel(wheel({ deltaY: -100, shiftKey: true })) === false, "a wall you can't change: left to Foundry");
canvas.walls.hover = null;
ok(WS.onWheel(wheel({ deltaY: -100, shiftKey: true })) === false, "no hovered wall: left to Foundry");
canvas.walls.hover = c; canvas.walls.active = false;
ok(WS.onWheel(wheel({ deltaY: -100, shiftKey: true })) === false, "another layer: left alone");
canvas.walls.active = true;
ok(WS.onWheel(wheel({ deltaY: -100, shiftKey: true, target: {} })) === false, "not over the canvas: left alone");
ok(WS.onWheel(wheel({ deltaY: -100, shiftKey: true, ctrlKey: true })) === false, "Ctrl (pinch zoom): left alone");
settings.scrollHeights = false;
ok(WS.onWheel(wheel({ deltaY: -100, shiftKey: true })) === false, "setting off: left alone");
delete settings.scrollHeights;
mods.get("wall-height").active = false;
ok(WS.onWheel(wheel({ deltaY: -100, shiftKey: true })) === false, "no Wall Height: left alone");
mods.get("wall-height").active = true;

// --- outlines mode
const O = await import("../overlay.js");
settings.outlines = "all"; game.user.isGM = false;
ok(O.outlineMode() === "controlled", "Every token is GM only");
game.user.isGM = true; ok(O.outlineMode() === "all", "GM: every token");

// Every token: a private vision for a token not seeing, destroyed when not needed
const made = [];
globalThis.CONFIG = { Canvas: { visionSourceClass: class { constructor(o) { this.o = o; made.push(this); } initialize() { this.los = { edges: new Set([{ wpPushed: 2, a: { x: 0, y: 0 }, b: { x: 1, y: 1 } }]) }; } destroy() { this.destroyed = true; } } } };
const drawn = [];
globalThis.PIXI.Graphics = class { clear() { drawn.length = 0; } lineStyle(w, c, a) { drawn.push(["style", c, a]); } drawPolygon() {} moveTo() { drawn.push(["move"]); } lineTo() {} };
canvas.interface = { addChild(g) { g.parent = this; } };
canvas.stage = { scale: { x: 1 } };
canvas.effects = { visionSources: new Map() };
const other = { id: "t2", name: "T2", center: { x: 0, y: 0 }, losHeight: 6, document: { elevation: 0, sight: { enabled: true } }, _getVisionSourceData: () => ({}) };
canvas.tokens = { placeables: [other] };
O.drawOverlay();
ok(made.length === 1 && drawn.some(d => d[0] === "move") && drawn.some(d => d[0] === "style" && d[2] < 0.6), "a token not seeing: its own vision worked out, outlined fainter");
O.drawOverlay();
ok(made.length === 1, "kept while nothing moves");
O.wallsChanged(); O.drawOverlay();
ok(made.length === 2 && made[0].destroyed, "a wall changed: worked out again, the old one destroyed");
settings.outlines = "off"; O.drawOverlay();
ok(made[1].destroyed, "off: private vision dropped");
done();
