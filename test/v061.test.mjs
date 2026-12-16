// 0.6.1: the lean fades with distance; the eye from the token's Z size.
import { createRequire } from "node:module";
import { ok, near, done, settings } from "./stubs.mjs";
globalThis.ClipperLib = createRequire(import.meta.url)("clipper-lib");
const L = await import("../lean.js");
const SW = await import("../sight-wrappers.js");

canvas.dimensions = { size: 100, distance: 5 };   // 20 px a foot; Lean Range 20 ft = 400 px
ok(near(L.leanFade(0), 1) && near(L.leanFade(400), 0) && near(L.leanFade(600), 0), "full at the wall, none at 20 ft and beyond");
ok(near(L.leanFade(200), 0.5) && L.leanFade(100) > 0.8, "half at 10 ft, most of it at 5 ft");
const far = L.leanToward({ x: 0, y: 0 }, { x: -500, y: 400 }, { x: 500, y: 400 }, 40);
ok(near(far.y, 0), "a wall 20 ft away: no lean at all");
const close = L.leanToward({ x: 0, y: 0 }, { x: -500, y: 60 }, { x: 500, y: 60 }, 40);
ok(close.y > 35 && close.y < 40, "a wall 3 ft away: nearly the full lean");
settings.leanRange = 0;
ok(near(L.leanToward({ x: 0, y: 0 }, { x: -500, y: 400 }, { x: 500, y: 400 }, 40).y, 40), "Lean Range 0: no fade");
delete settings.leanRange;

// Eye from Z
canvas.scene.dimensions = { distance: 5 };
const doc = (o) => ({ elevation: 0, width: 1, height: 1, depth: 1, texture: { scaleX: 1, scaleY: 1 }, flags: {}, ...o });
const eye = d => SW.eye({ document: d });
ok(near(eye(doc({ depth: 2 })), 8.9) && near(eye(doc({ depth: 0.5 })), 2.225) && near(eye(doc({})), 4.45), "Z 2: 8.9 ft, Z 0.5: 2.2 ft, Z 1: 4.45 ft");
ok(near(eye(doc({ depth: 2, elevation: 10 })), 18.9), "on top of its elevation");
ok(eye(doc({ depth: 2, elevation: 10, flags: { "wall-profile": { tokenHeight: 3 } } })) === 13, "its own Token Height wins");
ok(near(eye(doc({ width: 2, height: 2, depth: undefined })), 8.9), "no Z: the larger of X and Y");
settings.eyeFromDepth = false;
ok(near(eye(doc({ depth: 0.5 })), 4.45), "setting off: X and Y");
delete settings.eyeFromDepth;
settings.autoTokenHeight = false;
ok(near(eye(doc({ depth: 0.5 })), 3), "Default Token Height: Z scales it");
delete settings.autoTokenHeight;
ok(near(SW.eye(doc({ depth: 2 })), 8.9), "a TokenDocument works as well as a Token");
done();
