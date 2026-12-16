// 0.6.1: the lean fades with distance; the eye from the token's Z size.
import { createRequire } from "node:module";
import { ok, near, done, settings } from "./stubs.mjs";
globalThis.ClipperLib = createRequire(import.meta.url)("clipper-lib");
const L = await import("../lean.js");
const T = await import("../token-height.js");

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

// Eye from Z: a Token class with Wall Height's fixed losHeight on its prototype
class Tok { constructor(doc) { this.document = doc; } }
Object.defineProperty(Tok.prototype, "losHeight", { get() { return this.document.elevation + 4.45 * Math.max(this.document.width, this.document.height); } });
globalThis.WallHeight._autoLosHeight = true; globalThis.WallHeight._losHeightMulti = 0.89;
canvas.scene.dimensions = { distance: 5 };
const doc = (o) => ({ elevation: 0, width: 1, height: 1, depth: 1, texture: { scaleX: 1, scaleY: 1 }, flags: {}, ...o });
const t2 = new Tok(doc({ depth: 2 })), th = new Tok(doc({ depth: 0.5 })), t1 = new Tok(doc({}));
ok(T.adoptToken(t2) && T.adoptToken(th) && T.adoptToken(t1), "tokens adopted");
ok(T.adoptToken(t2) === false, "only once");
ok(near(t2.losHeight, 8.9) && near(th.losHeight, 2.225) && near(t1.losHeight, 4.45), "Z 2: 8.9 ft, Z 0.5: 2.2 ft, Z 1: as Wall Height");
t2.document.elevation = 10;
ok(near(t2.losHeight, 18.9), "on top of its elevation");
t2.document.flags["wall-profile"] = { tokenHeight: 3 };
ok(near(t2.losHeight, 14.45), "its own Token Height: Wall Height's answer");
delete t2.document.flags["wall-profile"];
const big = new Tok(doc({ width: 2, height: 2, depth: undefined })); T.adoptToken(big);
ok(near(big.losHeight, 8.9), "no Z: Wall Height's answer");
settings.eyeFromDepth = false;
ok(near(th.losHeight, 4.45), "setting off: Wall Height's answer");
delete settings.eyeFromDepth;
globalThis.WallHeight._autoLosHeight = false; globalThis.WallHeight._defaultTokenHeight = 6;
ok(near(th.losHeight, 3), "Wall Height's fixed height: Z scales it");
globalThis.WallHeight._autoLosHeight = true;
ok(T.adoptToken({ document: doc({}) }) === false, "no Wall Height losHeight: nothing to adopt");
done();
